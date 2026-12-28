from pydantic import BaseModel, Field, field_validator

from src.app.constant.statuses import ExamStatus, resolve_exam_status
from src.app.schemas.base import AppBaseModel


class EditedQuestion(BaseModel):
    content: str
    question_type: str = Field(alias="questionType", default="Trắc nghiệm")
    options: dict[str, dict[str, str | None]] | None = None
    image_url: str | None = Field(None, alias="imageUrl")
    source_label: str = Field("", alias="sourceLabel")
    score_weight: float = Field(0, alias="scoreWeight")
    is_passage: bool = Field(False, alias="isPassage")
    temp_id: str | None = Field(None, alias="tempId")
    temp_parent_id: str | None = Field(None, alias="tempParentId")
    correct_answer: str = Field("", alias="correctAnswer")
    explanation: str | None = None
    subject: str = ""

    model_config = {"populate_by_name": True}


class CreateExamSchema(AppBaseModel):
    title: str = Field(..., description="Tiêu đề đề thi")
    description: str | None = Field(None, description="Mô tả đề thi")
    duration: int = Field(..., description="Thời lượng làm bài (tính bằng phút)")
    status: ExamStatus = Field(
        ExamStatus.DRAFT, description="Trạng thái đề thi (draft, published, archived)"
    )
    subject: str = Field(..., description="ID môn học liên quan đến đề thi")
    question_ids: list[str | None] = Field(
        default_factory=list, description="Danh sách ID câu hỏi liên quan đến đề thi"
    )
    extraction_id: str | None = Field(
        None, description="ID trích xuất từ PDF (nếu có, sẽ lấy câu hỏi từ cache)"
    )
    extracted_questions: list[EditedQuestion] | None = Field(
        None, description="Câu hỏi đã chỉnh sửa từ frontend (nếu có)"
    )

    @field_validator("status", mode="before")
    @classmethod
    def _normalize_status(cls, value: object) -> object:
        # Nhận cả giá trị cũ frontend còn gửi (vd "Uncompleted" -> draft).
        if value is None or value == "":
            return ExamStatus.DRAFT
        if isinstance(value, str):
            resolved = resolve_exam_status(value)
            if resolved is None:
                raise ValueError("Trạng thái đề phải là draft, published hoặc archived")
            return resolved
        return value
