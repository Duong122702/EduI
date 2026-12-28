from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from sqlalchemy import ColumnElement, and_, delete, distinct, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.constant.statuses import RoomStatus, SubmissionStatus
from src.app.model.exam_papers import ExamPaper
from src.app.model.exam_rooms import ExamRoom
from src.app.model.exams import Exam
from src.app.model.paper_questions import PaperQuestion
from src.app.model.question_exams import QuestionExam
from src.app.model.questions import Questions
from src.app.model.submissions import Submission
from src.app.schemas.exam_room.room_filter_schema import RoomFilter

_DONE_STATUSES = (SubmissionStatus.SUBMITTED.value, SubmissionStatus.GRADED.value)


@dataclass(frozen=True)
class RoomRow:
    room: ExamRoom
    exam: Exam
    paper_count: int
    participant_count: int
    submitted_count: int


def status_condition(status: RoomStatus, now: datetime) -> ColumnElement[bool]:
    """Điều kiện SQL tương ứng trạng thái phòng (khớp exam_room_service.room_status)."""
    if status == RoomStatus.CLOSED:
        return ExamRoom.closed_at.is_not(None)
    open_ = ExamRoom.closed_at.is_(None)
    if status == RoomStatus.SCHEDULED:
        return and_(open_, ExamRoom.start_time > now)
    if status == RoomStatus.ONGOING:
        return and_(open_, ExamRoom.start_time <= now, ExamRoom.end_time > now)
    return and_(open_, ExamRoom.end_time <= now)


def _stat_columns():
    paper_count = (
        select(func.count(ExamPaper.id))
        .where(ExamPaper.room_id == ExamRoom.id)
        .scalar_subquery()
    )
    participant_count = (
        select(func.count(distinct(Submission.student_id)))
        .where(Submission.room_id == ExamRoom.id)
        .scalar_subquery()
    )
    submitted_count = (
        select(func.count(distinct(Submission.student_id)))
        .where(Submission.room_id == ExamRoom.id, Submission.status.in_(_DONE_STATUSES))
        .scalar_subquery()
    )
    return paper_count, participant_count, submitted_count


class ExamRoomCRUD:
    """Truy vấn phòng thi. Không tự commit: service quyết định transaction."""

    async def room_code_exists(self, db: AsyncSession, room_code: str) -> bool:
        result = await db.execute(
            select(ExamRoom.id).where(ExamRoom.room_code == room_code).limit(1)
        )
        return result.first() is not None

    async def get_room_row(
        self, db: AsyncSession, room_id: UUID, *, for_update: bool = False
    ) -> RoomRow | None:
        """for_update: khoá dòng phòng tới hết transaction (sửa / đóng / xoá)."""
        stmt = (
            select(ExamRoom, Exam, *_stat_columns())
            .join(Exam, Exam.id == ExamRoom.exam_id)
            .where(ExamRoom.id == room_id)
        )
        if for_update:
            # Đọc lại từ DB dù phòng đã có trong session: giá trị sau khi khoá
            # mới là giá trị dùng để quyết định.
            stmt = stmt.with_for_update(of=ExamRoom).execution_options(
                populate_existing=True
            )
        row = (await db.execute(stmt)).first()
        return RoomRow(*row) if row else None

    async def has_submissions(self, db: AsyncSession, room_id: UUID) -> bool:
        result = await db.execute(
            select(Submission.id).where(Submission.room_id == room_id).limit(1)
        )
        return result.first() is not None

    async def delete_papers(self, db: AsyncSession, room_id: UUID) -> None:
        """Xoá mọi mã đề của phòng (paper_questions xoá theo, ON DELETE CASCADE)."""
        await db.execute(delete(ExamPaper).where(ExamPaper.room_id == room_id))

    async def submit_doing_submissions(
        self, db: AsyncSession, room_id: UUID, now: datetime
    ) -> int:
        """Nộp hộ các bài còn đang làm (khi đóng phòng). Trả về số bài."""
        result = await db.execute(
            update(Submission)
            .where(
                Submission.room_id == room_id,
                Submission.status == SubmissionStatus.DOING.value,
            )
            .values(status=SubmissionStatus.SUBMITTED.value, submitted_at=now)
        )
        return result.rowcount or 0

    async def delete_room(self, db: AsyncSession, room_id: UUID) -> None:
        """Mã đề xoá theo (CASCADE); còn bài làm thì DB chặn (RESTRICT)."""
        await db.execute(delete(ExamRoom).where(ExamRoom.id == room_id))

    async def list_room_rows(
        self,
        db: AsyncSession,
        teacher_id: UUID,
        params: RoomFilter,
        now: datetime,
        page: int,
        page_size: int,
    ) -> tuple[list[RoomRow], int]:
        conditions: list[ColumnElement[bool]] = [Exam.created_by == teacher_id]
        if params.exam_id:
            conditions.append(ExamRoom.exam_id == params.exam_id)
        if params.status:
            conditions.append(status_condition(params.status, now))
        if params.search and params.search.strip():
            pattern = f"%{params.search.strip()}%"
            conditions.append(
                or_(ExamRoom.name.ilike(pattern), ExamRoom.room_code.ilike(pattern))
            )

        base = (
            select(ExamRoom.id)
            .join(Exam, Exam.id == ExamRoom.exam_id)
            .where(*conditions)
        )
        total = (
            await db.execute(select(func.count()).select_from(base.subquery()))
        ).scalar_one()

        result = await db.execute(
            select(ExamRoom, Exam, *_stat_columns())
            .join(Exam, Exam.id == ExamRoom.exam_id)
            .where(*conditions)
            .order_by(ExamRoom.start_time.desc(), ExamRoom.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        return [RoomRow(*row) for row in result.all()], total

    async def get_paper_summaries(
        self, db: AsyncSession, room_id: UUID
    ) -> list[tuple[ExamPaper, int]]:
        """Các mã đề của phòng kèm số câu thật (không tính đoạn văn chung)."""
        question_count = (
            select(func.count(PaperQuestion.id))
            .join(QuestionExam, QuestionExam.id == PaperQuestion.exam_question_id)
            .join(Questions, Questions.id == QuestionExam.question_id)
            .where(
                PaperQuestion.paper_id == ExamPaper.id, Questions.is_passage.is_(False)
            )
            .scalar_subquery()
        )
        result = await db.execute(
            select(ExamPaper, question_count)
            .where(ExamPaper.room_id == room_id)
            .order_by(ExamPaper.paper_code)
        )
        return [(paper, count) for paper, count in result.all()]

    async def get_open_room_codes(
        self, db: AsyncSession, exam_id: UUID, now: datetime
    ) -> list[str]:
        """Mã các phòng của đề còn chưa kết thúc (sắp diễn ra hoặc đang thi)."""
        result = await db.execute(
            select(ExamRoom.room_code).where(
                ExamRoom.exam_id == exam_id,
                or_(
                    status_condition(RoomStatus.SCHEDULED, now),
                    status_condition(RoomStatus.ONGOING, now),
                ),
            )
        )
        return list(result.scalars().all())


exam_room_crud = ExamRoomCRUD()
