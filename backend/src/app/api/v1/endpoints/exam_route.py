from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, File, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.api.deps import get_current_teacher
from src.app.core.database import get_db
from src.app.core.exceptions import CustomAPIException
from src.app.crud.crud_questions import QuestionCRUD
from src.app.model.user import User
from src.app.schemas.exam.auto_pick_schema import AutoPickRequest, AutoPickResponse
from src.app.schemas.exam.create_exam_schema import CreateExamSchema
from src.app.schemas.exam.exam_schema import ExamSchemaFilter
from src.app.schemas.exam.response.exam_response import (
    ExamQuestionsResponse,
    ExamResponse,
    ExamStatusResponse,
)
from src.app.schemas.exam.response.extraction_response import ExtractionResponse
from src.app.schemas.exam.update_exam_status_schema import UpdateExamStatusSchema
from src.app.schemas.response import APIResponse
from src.app.services.auto_pick_service import auto_pick_service
from src.app.services.exam_service import (
    exam_service,
    require_subject,
    validate_question_limits,
)
from src.app.services.extraction_service import extraction_service

router = APIRouter()


@router.get(
    "/get_all", response_model=APIResponse[ExamResponse], status_code=status.HTTP_200_OK
)
async def get_all_exam_route(
    teacher: Annotated[User, Depends(get_current_teacher)],
    db: Annotated[AsyncSession, Depends(get_db)],
    params: Annotated[ExamSchemaFilter, Depends()],
    page: int = 1,
    page_size: int = 10,
) -> APIResponse[ExamResponse]:
    exams = await exam_service.get_all_exam(
        db, params=params, created_by=teacher.id, page=page, page_size=page_size
    )
    return APIResponse(data=exams, message="Lấy danh sách đề thi thành công")


@router.post(
    "/extract-pdf",
    response_model=APIResponse[ExtractionResponse],
    status_code=status.HTTP_200_OK,
)
async def extract_exam_pdf_route(
    teacher: Annotated[User, Depends(get_current_teacher)],
    file: Annotated[UploadFile, File(description="File PDF đề thi")],
) -> APIResponse[ExtractionResponse]:
    file_bytes = await file.read()
    result = await extraction_service.extract_pdf(file_bytes)
    return APIResponse(data=result, message="Trích xuất đề thi thành công")


@router.post(
    "/auto-pick",
    response_model=APIResponse[AutoPickResponse],
    status_code=status.HTTP_200_OK,
)
async def auto_pick_questions_route(
    teacher: Annotated[User, Depends(get_current_teacher)],
    db: Annotated[AsyncSession, Depends(get_db)],
    data: AutoPickRequest,
) -> APIResponse[AutoPickResponse]:
    """Gợi ý bộ câu cho đề theo tỉ lệ mức độ và chủ đề; không tạo đề."""
    result = await auto_pick_service.auto_pick(db, data)
    return APIResponse(data=result, message="Tự động chọn câu hỏi thành công")


@router.post("/create", response_model=APIResponse, status_code=status.HTTP_201_CREATED)
async def create_exam_route(
    teacher: Annotated[User, Depends(get_current_teacher)],
    db: Annotated[AsyncSession, Depends(get_db)],
    data: CreateExamSchema,
) -> APIResponse:
    subject = require_subject(data.subject)
    data.subject = subject.value

    # Kiểm tra toàn bộ TRƯỚC khi ghi DB, để đề không hợp lệ không để lại câu
    # hỏi mồ côi trong ngân hàng và người dùng vẫn sửa/lưu lại được.
    questions_dicts: list[dict] | None = None
    bank_question_ids: list[str] = []
    if data.extraction_id:
        cached = await extraction_service.get_extraction(data.extraction_id)
        source = (
            data.extracted_questions
            if data.extracted_questions is not None
            else cached.questions
        )
        questions_dicts = [q.model_dump(by_alias=False) for q in source]
        for d in questions_dicts:
            d["subject"] = subject.value
        validate_question_limits(
            subject,
            [(d.get("question_type"), bool(d.get("is_passage"))) for d in questions_dicts],
        )
    elif data.question_ids:
        bank_question_ids = await exam_service.prepare_bank_questions(
            db, [qid for qid in data.question_ids if qid], subject
        )

    if questions_dicts is not None:
        saved = await QuestionCRUD().add_multiple_questions_crud(db, questions_dicts)
        # Câu trùng dùng lại id câu đã có -> một câu lặp trong file chỉ vào đề 1 lần.
        question_ids = list(dict.fromkeys(saved.ids))
    else:
        question_ids = bank_question_ids

    exam = await exam_service.create_exams(db, data, created_by=teacher.id)

    if question_ids:
        await exam_service.add_question_to_exam(
            db,
            [
                {"exam_id": exam.id, "question_id": q_id, "order_index": index}
                for index, q_id in enumerate(question_ids, start=1)
            ],
        )

    if data.extraction_id:
        await extraction_service.delete_extraction(data.extraction_id)

    return APIResponse(message="Tạo đề thi thành công")


@router.get(
    "/{exam_id}/questions",
    response_model=APIResponse[ExamQuestionsResponse],
    status_code=status.HTTP_200_OK,
)
async def get_exam_questions_route(
    exam_id: UUID,
    teacher: Annotated[User, Depends(get_current_teacher)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> APIResponse[ExamQuestionsResponse]:
    data = await exam_service.get_exam_questions_view(db, exam_id, teacher.id)
    return APIResponse(data=data, message="Lấy câu hỏi của đề thi thành công")


@router.patch(
    "/{exam_id}/status",
    response_model=APIResponse[ExamStatusResponse],
    status_code=status.HTTP_200_OK,
)
async def change_exam_status_route(
    exam_id: UUID,
    teacher: Annotated[User, Depends(get_current_teacher)],
    db: Annotated[AsyncSession, Depends(get_db)],
    data: UpdateExamStatusSchema,
) -> APIResponse[ExamStatusResponse]:
    exam = await exam_service.change_exam_status(db, exam_id, teacher.id, data.status)
    return APIResponse(
        data=ExamStatusResponse(id=exam.id, status=exam.status),
        message="Cập nhật trạng thái đề thi thành công",
    )


@router.delete(
    "/{exam_id}/questions/{question_id}",
    response_model=APIResponse,
    status_code=status.HTTP_200_OK,
)
async def remove_question_from_exam_route(
    exam_id: UUID,
    question_id: UUID,
    teacher: Annotated[User, Depends(get_current_teacher)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> APIResponse:
    removed = await exam_service.remove_question_from_exam(db, exam_id, question_id, teacher.id)
    n_passages = sum(1 for q in removed if q.is_passage)
    n_questions = len(removed) - n_passages
    parts = []
    if n_questions:
        parts.append(f"{n_questions} câu hỏi")
    if n_passages:
        parts.append(f"{n_passages} đoạn văn chung")
    return APIResponse(message=f"Đã gỡ {' và '.join(parts)} khỏi đề thi")


@router.post(
    "/add_questions", response_model=APIResponse, status_code=status.HTTP_200_OK
)
async def add_questions_to_exam_route(
    teacher: Annotated[User, Depends(get_current_teacher)],
    db: Annotated[AsyncSession, Depends(get_db)],
    exam_id: str,
    question_ids: list[str],
) -> APIResponse:
    exam = await exam_service.get_exam_by_id(db, exam_id)
    if not exam:
        raise CustomAPIException(
            status_code=status.HTTP_404_NOT_FOUND,
            code="NOT_FOUND",
            message="Đề thi không tồn tại",
        )
    if exam.created_by != teacher.id:
        raise CustomAPIException(
            status_code=status.HTTP_403_FORBIDDEN,
            code="FORBIDDEN",
            message="Bạn không có quyền thao tác trên đề thi này",
        )
    if question_ids:
        await exam_service.ensure_exam_editable(db, exam)
        subject = require_subject(exam.subject)
        # Tính giới hạn trên tổng số câu của đề (câu đã có + câu thêm mới).
        existing = await exam_service.get_exam_questions(db, exam.id)
        ordered_ids = await exam_service.prepare_bank_questions(
            db, [qid for qid in question_ids if qid], subject, existing=existing
        )
        if ordered_ids:
            current_max_index = await exam_service.get_max_order_index_of_exam(db, exam.id)
            await exam_service.add_question_to_exam(
                db,
                [
                    {"exam_id": exam.id, "question_id": q_id, "order_index": index}
                    for index, q_id in enumerate(ordered_ids, start=(current_max_index or 0) + 1)
                ],
            )
    return APIResponse(message="Thêm câu hỏi vào đề thi thành công")
