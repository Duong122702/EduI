from dataclasses import asdict, dataclass

from fastapi import Form
from pydantic import BaseModel, ConfigDict, field_validator

from src.app.utils.topics import normalize_topic


class QuestionUpdateSchema(BaseModel):
    """
    Dữ liệu sửa câu hỏi. Chỉ những field thực sự được gửi lên mới được cập nhật
    (crud dùng model_dump(exclude_unset=True)).
    """

    model_config = ConfigDict(extra="ignore")

    subject: str | None = None
    content: str | None = None
    source_label: str | None = None
    score_weight: float | None = None
    level: str | None = None
    question_type: str | None = None
    correct_answer: str | None = None
    topic: str | None = None
    explanation: str | None = None
    parent_id: str | None = None
    is_passage: bool | None = None
    option_A_content: str | None = None
    option_B_content: str | None = None
    option_C_content: str | None = None
    option_D_content: str | None = None

    @field_validator("topic")
    @classmethod
    def _normalize_topic(cls, v: str | None) -> str | None:
        # Gửi chuỗi rỗng = xoá hết chủ đề (normalize_topic trả về None).
        return normalize_topic(v)


@dataclass
class QuestionUpdateForm:
    """
    Đọc dữ liệu sửa câu hỏi từ multipart form (route còn nhận file ảnh nên
    không dùng được Form-model của FastAPI; Depends() trên BaseModel thì lại
    đọc từ query string). Field không gửi lên = None = không cập nhật.
    """

    subject: str | None = Form(None)
    content: str | None = Form(None)
    source_label: str | None = Form(None)
    score_weight: float | None = Form(None)
    level: str | None = Form(None)
    question_type: str | None = Form(None)
    correct_answer: str | None = Form(None)
    topic: str | None = Form(None)
    explanation: str | None = Form(None)
    parent_id: str | None = Form(None)
    is_passage: bool | None = Form(None)
    option_A_content: str | None = Form(None)
    option_B_content: str | None = Form(None)
    option_C_content: str | None = Form(None)
    option_D_content: str | None = Form(None)

    def to_schema(self) -> QuestionUpdateSchema:
        sent = {k: v for k, v in asdict(self).items() if v is not None}
        return QuestionUpdateSchema(**sent)
