"""Dữ liệu học sinh gửi lên khi vào phòng, lưu đáp án và nộp bài."""

import uuid

from pydantic import Field, field_validator

from src.app.schemas.base import AppBaseModel

# Một đề THPT dài nhất cỡ 40 câu; chặn trên để một request không ghi quá nhiều dòng.
MAX_ANSWERS_PER_REQUEST = 200
SHORT_ANSWER_MAX_LENGTH = 50


class JoinRoomSchema(AppBaseModel):
    password: str | None = Field(None, max_length=64)

    @field_validator("password")
    @classmethod
    def _strip(cls, value: str | None) -> str | None:
        value = (value or "").strip()
        return value or None


class AnswerItem(AppBaseModel):
    """
    Câu trả lời theo nhãn HIỂN THỊ trên mã đề của học sinh.
    - Trắc nghiệm: "B"
    - Đúng/Sai: "A_TRUE,C_FALSE" (được trả lời từng ý)
    - Trả lời ngắn: chuỗi tự do
    null hoặc chuỗi rỗng = bỏ câu trả lời.
    """

    question_id: uuid.UUID
    answer: str | None = Field(None, max_length=200)


class SaveAnswersSchema(AppBaseModel):
    answers: list[AnswerItem] = Field(
        default_factory=list, max_length=MAX_ANSWERS_PER_REQUEST
    )


class SubmitSchema(SaveAnswersSchema):
    """Nộp bài, kèm các câu trả lời chưa kịp lưu (nếu có)."""
