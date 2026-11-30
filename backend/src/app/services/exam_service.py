from collections import Counter
from collections.abc import Iterable
from typing import Protocol
from uuid import UUID

from fastapi import status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.constant.subject_rules import (
    SUBJECT_RULES,
    Subject,
    resolve_question_type,
    resolve_subject,
)
from src.app.core.exceptions import CustomAPIException
from src.app.crud.crud_exams import ExamCRUD
from src.app.crud.crud_questions import QuestionCRUD
from src.app.model.exams import Exam
from src.app.model.question_exams import QuestionExam
from src.app.model.questions import Questions
from src.app.schemas.exam.create_exam_schema import CreateExamSchema
from src.app.schemas.exam.exam_schema import ExamSchemaFilter
from src.app.schemas.exam.response.exam_response import ExamResponse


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
        return ExamResponse(data=exams_list, total=total)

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
