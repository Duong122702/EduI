"""Truy vấn bài làm của học sinh. Không tự commit: service quyết định transaction."""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal
from uuid import UUID

from sqlalchemy import ColumnElement, delete, func, literal_column, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.constant.statuses import SubmissionStatus
from src.app.model.exam_papers import ExamPaper
from src.app.model.exam_rooms import ExamRoom
from src.app.model.exams import Exam
from src.app.model.paper_questions import PaperQuestion
from src.app.model.question_exams import QuestionExam
from src.app.model.questions import Questions
from src.app.model.student_answers import StudentAnswer
from src.app.model.submissions import Submission
from src.app.model.user import User

# Cho phép lưu / nộp trễ một chút sau hạn nộp (mạng chậm, lệch đồng hồ).
SUBMIT_GRACE = timedelta(seconds=30)


def deadline_expression() -> ColumnElement:
    """
    Hạn nộp tính trong SQL, khớp student_exam_service.submission_deadline:
    min(giờ vào + thời lượng đề, giờ kết thúc phòng).
    Cần join exam_rooms và exams.
    """
    return func.least(
        Submission.started_at + literal_column("interval '1 minute'") * Exam.duration,
        ExamRoom.end_time,
    )


@dataclass(frozen=True)
class RoomForStudent:
    room: ExamRoom
    exam: Exam
    question_count: int


@dataclass(frozen=True)
class SubmissionRow:
    submission: Submission
    room: ExamRoom
    exam: Exam
    paper: ExamPaper


@dataclass(frozen=True)
class RoomSubmissionRow:
    """Một bài làm trong bảng điểm của phòng (phía giáo viên)."""

    submission: Submission
    student_name: str | None
    student_email: str
    paper_code: str
    answered_count: int
    correct_count: int


class SubmissionCRUD:
    async def get_room_by_code(
        self, db: AsyncSession, room_code: str
    ) -> RoomForStudent | None:
        question_count = (
            select(func.count(QuestionExam.id))
            .join(Questions, Questions.id == QuestionExam.question_id)
            .where(QuestionExam.exam_id == Exam.id, Questions.is_passage.is_(False))
            .scalar_subquery()
        )
        row = (
            await db.execute(
                select(ExamRoom, Exam, question_count)
                .join(Exam, Exam.id == ExamRoom.exam_id)
                .where(ExamRoom.room_code == room_code)
            )
        ).first()
        return RoomForStudent(*row) if row else None

    async def finalize_expired(
        self,
        db: AsyncSession,
        now: datetime,
        grace: timedelta = SUBMIT_GRACE,
        *,
        room_id: UUID | None = None,
        student_id: UUID | None = None,
        submission_id: UUID | None = None,
        teacher_id: UUID | None = None,
    ) -> int:
        """
        Nộp hộ các bài đang làm đã quá hạn nộp (+ grace), ghi giờ nộp = hạn nộp.
        Không có tiến trình chạy nền: gọi trước mỗi lần đọc / ghi bài làm.
        """
        deadline = deadline_expression()
        conditions: list[ColumnElement[bool]] = [
            Submission.room_id == ExamRoom.id,
            ExamRoom.exam_id == Exam.id,
            Submission.status == SubmissionStatus.DOING.value,
            # So với một mốc thời gian có múi giờ (Postgres không suy được kiểu
            # của tham số trong "deadline + :grace").
            deadline <= now - grace,
        ]
        if room_id is not None:
            conditions.append(Submission.room_id == room_id)
        if student_id is not None:
            conditions.append(Submission.student_id == student_id)
        if submission_id is not None:
            conditions.append(Submission.id == submission_id)
        if teacher_id is not None:
            conditions.append(Exam.created_by == teacher_id)
        result = await db.execute(
            update(Submission)
            .where(*conditions)
            .values(status=SubmissionStatus.SUBMITTED.value, submitted_at=deadline)
            .execution_options(synchronize_session=False)
        )
        return result.rowcount or 0

    async def get_student_submissions(
        self, db: AsyncSession, room_id: UUID, student_id: UUID
    ) -> list[Submission]:
        result = await db.execute(
            select(Submission)
            .where(Submission.room_id == room_id, Submission.student_id == student_id)
            .order_by(Submission.started_at)
            .execution_options(populate_existing=True)
        )
        return list(result.scalars().all())

    async def paper_loads(
        self, db: AsyncSession, room_id: UUID
    ) -> list[tuple[UUID, int]]:
        """Các mã đề của phòng kèm số lượt làm đã nhận mã đề đó."""
        result = await db.execute(
            select(ExamPaper.id, func.count(Submission.id))
            .outerjoin(Submission, Submission.paper_id == ExamPaper.id)
            .where(ExamPaper.room_id == room_id)
            .group_by(ExamPaper.id)
            .order_by(ExamPaper.paper_code)
        )
        return [(paper_id, count) for paper_id, count in result.all()]

    async def get_submission_row(
        self, db: AsyncSession, submission_id: UUID, *, for_update: bool = False
    ) -> SubmissionRow | None:
        stmt = (
            select(Submission, ExamRoom, Exam, ExamPaper)
            .join(ExamRoom, ExamRoom.id == Submission.room_id)
            .join(Exam, Exam.id == ExamRoom.exam_id)
            .join(ExamPaper, ExamPaper.id == Submission.paper_id)
            .where(Submission.id == submission_id)
            .execution_options(populate_existing=True)
        )
        if for_update:
            stmt = stmt.with_for_update(of=Submission)
        row = (await db.execute(stmt)).first()
        return SubmissionRow(*row) if row else None

    async def get_paper_questions(
        self, db: AsyncSession, paper_id: UUID
    ) -> list[tuple[PaperQuestion, Questions]]:
        result = await db.execute(
            select(PaperQuestion, Questions)
            .join(QuestionExam, QuestionExam.id == PaperQuestion.exam_question_id)
            .join(Questions, Questions.id == QuestionExam.question_id)
            .where(PaperQuestion.paper_id == paper_id)
            .order_by(PaperQuestion.question_order)
        )
        return [(slot, question) for slot, question in result.all()]

    async def count_paper_questions(self, db: AsyncSession, paper_id: UUID) -> int:
        result = await db.execute(
            select(func.count(PaperQuestion.id))
            .join(QuestionExam, QuestionExam.id == PaperQuestion.exam_question_id)
            .join(Questions, Questions.id == QuestionExam.question_id)
            .where(PaperQuestion.paper_id == paper_id, Questions.is_passage.is_(False))
        )
        return result.scalar_one()

    async def get_answers(
        self, db: AsyncSession, submission_id: UUID
    ) -> dict[UUID, str]:
        result = await db.execute(
            select(StudentAnswer.question_id, StudentAnswer.selected_answer).where(
                StudentAnswer.submission_id == submission_id,
                StudentAnswer.selected_answer.is_not(None),
            )
        )
        return dict(result.tuples().all())

    async def count_answers(self, db: AsyncSession, submission_id: UUID) -> int:
        result = await db.execute(
            select(func.count(StudentAnswer.id)).where(
                StudentAnswer.submission_id == submission_id,
                StudentAnswer.selected_answer.is_not(None),
            )
        )
        return result.scalar_one()

    async def get_answer_rows(
        self, db: AsyncSession, submission_id: UUID
    ) -> dict[UUID, StudentAnswer]:
        """Câu trả lời kèm kết quả chấm, theo question_id."""
        result = await db.execute(
            select(StudentAnswer).where(StudentAnswer.submission_id == submission_id)
        )
        return {answer.question_id: answer for answer in result.scalars()}

    async def exam_max_score(self, db: AsyncSession, exam_id: UUID) -> Decimal:
        """Tổng điểm của đề: cộng score_weight các câu (không tính đoạn văn chung)."""
        result = await db.execute(
            select(func.coalesce(func.sum(Questions.score_weight), 0))
            .join(QuestionExam, QuestionExam.question_id == Questions.id)
            .where(QuestionExam.exam_id == exam_id, Questions.is_passage.is_(False))
        )
        return Decimal(str(result.scalar_one()))

    async def list_room_submissions(
        self, db: AsyncSession, room_id: UUID
    ) -> list[RoomSubmissionRow]:
        """Mọi bài làm của phòng, xếp theo học sinh rồi theo giờ vào."""
        answered = (
            select(func.count(StudentAnswer.id))
            .where(
                StudentAnswer.submission_id == Submission.id,
                StudentAnswer.selected_answer.is_not(None),
            )
            .scalar_subquery()
        )
        correct = (
            select(func.count(StudentAnswer.id))
            .where(
                StudentAnswer.submission_id == Submission.id,
                StudentAnswer.is_correct.is_(True),
            )
            .scalar_subquery()
        )
        result = await db.execute(
            select(
                Submission,
                User.full_name,
                User.email,
                ExamPaper.paper_code,
                answered,
                correct,
            )
            .join(User, User.id == Submission.student_id)
            .join(ExamPaper, ExamPaper.id == Submission.paper_id)
            .where(Submission.room_id == room_id)
            .order_by(
                func.lower(func.coalesce(User.full_name, User.email)),
                User.email,
                Submission.started_at,
            )
            .execution_options(populate_existing=True)
        )
        return [RoomSubmissionRow(*row) for row in result.all()]

    async def write_answers(
        self,
        db: AsyncSession,
        submission_id: UUID,
        answers: Iterable[tuple[UUID, str | None]],
    ) -> None:
        """Ghi đè câu trả lời (theo nhãn gốc). None = xoá câu trả lời của câu đó."""
        upserts: dict[UUID, str] = {}
        removals: set[UUID] = set()
        for question_id, answer in answers:
            if answer is None:
                removals.add(question_id)
                upserts.pop(question_id, None)
            else:
                upserts[question_id] = answer
                removals.discard(question_id)

        if removals:
            await db.execute(
                delete(StudentAnswer).where(
                    StudentAnswer.submission_id == submission_id,
                    StudentAnswer.question_id.in_(removals),
                )
            )
        if upserts:
            stmt = insert(StudentAnswer).values(
                [
                    {
                        "submission_id": submission_id,
                        "question_id": question_id,
                        "selected_answer": answer,
                    }
                    for question_id, answer in upserts.items()
                ]
            )
            await db.execute(
                stmt.on_conflict_do_update(
                    constraint="uq_student_answers_submission_question",
                    set_={"selected_answer": stmt.excluded.selected_answer},
                )
            )


submission_crud = SubmissionCRUD()
