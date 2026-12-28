from collections import Counter
from collections.abc import Iterable
from datetime import UTC, datetime
from typing import Protocol
from uuid import UUID

from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.constant.codes import ExamRoomCodes
from src.app.constant.statuses import ExamStatus, resolve_exam_status
from src.app.constant.subject_rules import (
    SUBJECT_RULES,
    Subject,
    resolve_question_type,
    resolve_subject,
)
from src.app.core.exceptions import CustomAPIException
from src.app.crud.crud_exam_rooms import exam_room_crud
from src.app.crud.crud_exams import ExamCRUD
from src.app.crud.crud_questions import QuestionCRUD
from src.app.model.exams import Exam
from src.app.model.question_exams import QuestionExam
from src.app.model.questions import Questions
from src.app.schemas.exam.create_exam_schema import CreateExamSchema
from src.app.schemas.exam.exam_schema import ExamSchemaFilter
from src.app.schemas.exam.response.exam_response import (
    ExamQuestionResponse,
    ExamQuestionsResponse,
    ExamResponse,
)
from src.app.schemas.question.response.QuestionResponse import QuestionResponse


class _QuestionLike(Protocol):
    question_type: str
    is_passage: bool


def _bad_request(message: str) -> CustomAPIException:
    return CustomAPIException(
        status_code=status.HTTP_400_BAD_REQUEST, code="BAD_REQUEST", message=message
    )


def require_subject(subject: str) -> Subject:
    resolved = resolve_subject(subject)
    if resolved is None:
        supported = ", ".join(s.value for s in Subject)
        raise _bad_request(f"Môn học '{subject}' không được hỗ trợ. Các môn hợp lệ: {supported}")
    return resolved


def validate_question_limits(
    subject: Subject, questions: Iterable[tuple[str | None, bool]]
) -> None:
    """
    Kiểm tra số câu mỗi loại theo cấu trúc đề của môn.
    `questions` là các cặp (question_type, is_passage). Đoạn văn chung không tính.
    """
    rules = SUBJECT_RULES.get(subject, {})
    counts: Counter = Counter()
    for raw_type, is_passage in questions:
        if is_passage:
            continue
        q_type = resolve_question_type(raw_type)
        if q_type is None or q_type not in rules:
            raise _bad_request(f"Câu hỏi loại '{raw_type}' không được phép cho môn {subject.value}")
        counts[q_type] += 1

    for q_type, count in counts.items():
        if count > rules[q_type]:
            raise _bad_request(
                f"Số lượng câu hỏi loại {q_type.value} ({count}) vượt quá giới hạn "
                f"cho phép của môn {subject.value} ({rules[q_type]})"
            )


def _pairs(questions: Iterable[_QuestionLike]) -> list[tuple[str | None, bool]]:
    return [(q.question_type, bool(q.is_passage)) for q in questions]


def ensure_exam_ready(questions: Iterable[Questions]) -> None:
    """
    Đề đủ điều kiện để chốt (published) / mở phòng thi: có ít nhất một câu thật
    và câu nào cũng có đáp án đúng. Đoạn văn chung không tính.
    """
    real = [q for q in questions if not q.is_passage]
    if not real:
        raise CustomAPIException(
            status_code=status.HTTP_400_BAD_REQUEST,
            code=ExamRoomCodes.EXAM_EMPTY,
            message="Đề chưa có câu hỏi nào",
        )
    missing = [q for q in real if not (q.correct_answer or "").strip()]
    if missing:
        raise CustomAPIException(
            status_code=status.HTTP_400_BAD_REQUEST,
            code=ExamRoomCodes.EXAM_MISSING_ANSWER,
            message=f"Còn {len(missing)} câu hỏi chưa có đáp án đúng",
            details={"question_ids": [str(q.id) for q in missing]},
        )


class ExamService:
    async def get_all_exam(
        self,
        db: AsyncSession,
        params: ExamSchemaFilter,
        created_by: UUID,
        page: int = 1,
        page_size: int = 10,
    ) -> ExamResponse:
        exams_list, total = await ExamCRUD().get_all_exam(
            db, params=params, created_by=created_by, page=page, page_size=page_size
        )
        return ExamResponse(exams=exams_list, total=total)

    async def get_owned_exam(self, db: AsyncSession, exam_id: UUID, teacher_id: UUID) -> Exam:
        exam = await db.get(Exam, exam_id)
        if exam is None:
            raise CustomAPIException(
                status_code=status.HTTP_404_NOT_FOUND, code="NOT_FOUND", message="Đề thi không tồn tại"
            )
        if exam.created_by != teacher_id:
            raise CustomAPIException(
                status_code=status.HTTP_403_FORBIDDEN,
                code="FORBIDDEN",
                message="Bạn không có quyền thao tác trên đề thi này",
            )
        return exam

    async def ensure_exam_editable(self, db: AsyncSession, exam: Exam) -> None:
        """
        Đề đã dùng trong phòng thi thì khoá câu hỏi (thêm / gỡ): các mã đề đã sinh
        và bài làm của học sinh dựa trên đúng bộ câu này. Phòng không mở lại được,
        nên khoá là vĩnh viễn; muốn đổi câu thì tạo đề mới.
        """
        room_codes = await ExamCRUD().get_room_codes_of_exam(db, exam.id)
        if room_codes:
            raise CustomAPIException(
                status_code=status.HTTP_409_CONFLICT,
                code=ExamRoomCodes.EXAM_IN_USE,
                message="Không thể thay đổi câu hỏi vì đề đã được dùng trong phòng thi "
                f"{', '.join(room_codes)}. Hãy tạo đề mới nếu cần thay đổi.",
                details={"room_codes": room_codes},
            )

    async def change_exam_status(
        self,
        db: AsyncSession,
        exam_id: UUID,
        teacher_id: UUID,
        new_status: ExamStatus,
        now: datetime | None = None,
    ) -> Exam:
        """
        Đổi trạng thái đề:
        - -> published: đề phải có câu hỏi và đủ đáp án.
        - -> draft: chặn nếu đề đã từng dùng trong phòng thi.
        - -> archived: chặn nếu đề còn phòng sắp diễn ra / đang thi.
        """
        exam = await self.get_owned_exam(db, exam_id, teacher_id)
        if resolve_exam_status(exam.status) == new_status:
            return exam

        crud = ExamCRUD()
        if new_status == ExamStatus.PUBLISHED:
            ensure_exam_ready(q for _, q in await crud.get_exam_question_rows(db, exam.id))
        elif new_status == ExamStatus.DRAFT:
            room_codes = await crud.get_room_codes_of_exam(db, exam.id)
            if room_codes:
                raise CustomAPIException(
                    status_code=status.HTTP_409_CONFLICT,
                    code=ExamRoomCodes.INVALID_STATUS_TRANSITION,
                    message="Không thể chuyển đề về bản nháp vì đề đã được dùng trong "
                    f"phòng thi {', '.join(room_codes)}",
                    details={"room_codes": room_codes},
                )
        elif new_status == ExamStatus.ARCHIVED:
            open_codes = await exam_room_crud.get_open_room_codes(
                db, exam.id, now or datetime.now(UTC)
            )
            if open_codes:
                raise CustomAPIException(
                    status_code=status.HTTP_409_CONFLICT,
                    code=ExamRoomCodes.INVALID_STATUS_TRANSITION,
                    message="Không thể lưu trữ đề vì còn phòng thi chưa kết thúc: "
                    f"{', '.join(open_codes)}",
                    details={"room_codes": open_codes},
                )

        exam.status = new_status.value
        await db.commit()
        return exam

    async def get_exam_questions_view(
        self, db: AsyncSession, exam_id: UUID, teacher_id: UUID
    ) -> ExamQuestionsResponse:
        exam = await self.get_owned_exam(db, exam_id, teacher_id)
        crud = ExamCRUD()
        rows = await crud.get_exam_question_rows(db, exam.id)
        return ExamQuestionsResponse(
            exam_id=exam.id,
            title=exam.title,
            subject=exam.subject,
            room_codes=await crud.get_room_codes_of_exam(db, exam.id),
            questions=[
                ExamQuestionResponse.model_validate(
                    {**QuestionResponse.model_validate(q).model_dump(), "order_index": link.order_index}
                )
                for link, q in rows
            ],
        )

    async def remove_question_from_exam(
        self, db: AsyncSession, exam_id: UUID, question_id: UUID, teacher_id: UUID
    ) -> list[Questions]:
        """
        Gỡ một câu khỏi đề (câu hỏi vẫn còn trong ngân hàng). Trả về các câu đã gỡ.
        - Gỡ đoạn văn chung -> gỡ luôn các câu con của nó trong đề.
        - Gỡ câu con cuối cùng của một đoạn văn -> gỡ luôn đoạn văn đó.
        - Đề đã gắn vào phòng thi -> chặn (học sinh có thể đang làm / đã nộp bài).
        """
        exam = await self.get_owned_exam(db, exam_id, teacher_id)
        crud = ExamCRUD()
        await self.ensure_exam_editable(db, exam)

        rows = await crud.get_exam_question_rows(db, exam.id)
        in_exam = {q.id: q for _, q in rows}
        target = in_exam.get(question_id)
        if target is None:
            raise CustomAPIException(
                status_code=status.HTTP_404_NOT_FOUND,
                code="NOT_FOUND",
                message="Câu hỏi không nằm trong đề thi này",
            )

        to_remove = {target.id}
        if target.is_passage:
            to_remove |= {q.id for q in in_exam.values() if q.parent_id == target.id}
        elif target.parent_id and target.parent_id in in_exam:
            siblings_left = [
                q for q in in_exam.values()
                if q.parent_id == target.parent_id and q.id not in to_remove
            ]
            if not siblings_left:
                to_remove.add(target.parent_id)

        remaining = [link for link, q in rows if q.id not in to_remove]
        await crud.remove_links_and_reorder(db, exam.id, to_remove, remaining)
        return [q for _, q in rows if q.id in to_remove]

    async def get_exam_by_id(self, db: AsyncSession, exam_id: str) -> Exam | None:
        exam = await ExamCRUD().get_exam_by_id(db, exam_id)
        return exam

    async def create_exams(
        self, db: AsyncSession, data: CreateExamSchema, created_by: UUID
    ) -> Exam:
        new_exam = await ExamCRUD().create_exams(db, data, created_by)
        return new_exam

    async def add_question_to_exam(
        self, db: AsyncSession, exam_question_data: list[dict]
    ) -> None:
        await ExamCRUD().add_questions_to_exam(db, exam_question_data)

    async def get_max_order_index_of_exam(self, db: AsyncSession, exam_id: UUID) -> int:
        max_order_index = await ExamCRUD().get_max_order_index_of_exam(db, exam_id)
        return max_order_index

    async def get_exam_questions(self, db: AsyncSession, exam_id: UUID) -> list[Questions]:
        result = await db.execute(
            select(Questions)
            .join(QuestionExam, QuestionExam.question_id == Questions.id)
            .where(QuestionExam.exam_id == exam_id)
        )
        return list(result.scalars().all())

    async def prepare_bank_questions(
        self,
        db: AsyncSession,
        question_ids: list[str],
        subject: Subject,
        existing: list[Questions] | None = None,
    ) -> list[str]:
        """
        Kiểm tra các câu chọn từ ngân hàng rồi trả về danh sách id theo thứ tự
        đưa vào đề. Câu con được tự động kèm theo đoạn văn cha (đặt ngay trước
        câu con đầu tiên) để đề hiển thị được phần đọc hiểu chung.
        """
        existing = existing or []
        existing_ids = {str(q.id) for q in existing}
        wanted = list(dict.fromkeys(qid for qid in question_ids if qid and qid not in existing_ids))
        if not wanted:
            return []

        questions = await QuestionCRUD().get_questions_by_questions_ids(db, wanted)
        by_id = {str(q.id): q for q in questions}
        missing = [qid for qid in wanted if qid not in by_id]
        if missing:
            raise _bad_request(f"Không tìm thấy {len(missing)} câu hỏi đã chọn")

        parent_ids = {
            str(q.parent_id) for q in questions
            if q.parent_id and str(q.parent_id) not in by_id and str(q.parent_id) not in existing_ids
        }
        if parent_ids:
            for parent in await QuestionCRUD().get_questions_by_questions_ids(db, list(parent_ids)):
                by_id[str(parent.id)] = parent

        ordered: list[str] = []
        for qid in wanted:
            q = by_id[qid]
            parent_id = str(q.parent_id) if q.parent_id else None
            if parent_id and parent_id in by_id and parent_id not in ordered:
                ordered.append(parent_id)
            if qid not in ordered:
                ordered.append(qid)

        selected = [by_id[qid] for qid in ordered]
        for q in selected:
            if resolve_subject(q.subject) != subject:
                raise _bad_request(
                    f"Câu hỏi '{q.source_label or q.id}' thuộc môn {q.subject}, "
                    f"không thuộc môn {subject.value} của đề"
                )
        validate_question_limits(subject, _pairs([*existing, *selected]))
        return ordered


exam_service = ExamService()
