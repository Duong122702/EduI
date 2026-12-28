import uuid
from datetime import datetime

from src.app.schemas.base import AppBaseModel
from src.app.schemas.question.response.QuestionResponse import QuestionResponse


class DataResponse(AppBaseModel):
    id: uuid.UUID
    title: str
    description: str | None
    duration: int
    created_by: uuid.UUID
    created_at: datetime
    status: str
    subject: str
    room_codes: list[str | None] = []
    # Số câu hỏi thật trong đề (không tính đoạn văn chung).
    question_count: int = 0


class ExamResponse(AppBaseModel):
    # Tên "exams" khớp với frontend (trước là "data" nên danh sách đề luôn rỗng).
    exams: list[DataResponse]
    total: int


class ExamQuestionResponse(QuestionResponse):
    order_index: int


class ExamQuestionsResponse(AppBaseModel):
    exam_id: uuid.UUID
    title: str
    subject: str
    room_codes: list[str] = []
    questions: list[ExamQuestionResponse]


class ExamStatusResponse(AppBaseModel):
    id: uuid.UUID
    status: str
