from pydantic import Field

from src.app.schemas.base import AppBaseModel
from src.app.schemas.question.response.QuestionResponse import QuestionResponse


class AutoPickRequest(AppBaseModel):
    subject: str = Field(..., description="Môn của đề")
    level_ratios: dict[str, float] = Field(
        ...,
        description="Tỉ lệ % theo mức độ, VD {'Nhận biết': 40, 'Thông hiểu': 30, ...}; "
        "tổng phải bằng 100",
    )
    topics: list[str] = Field(
        default_factory=list,
        description="Chỉ lấy câu thuộc ít nhất một chủ đề trong danh sách; rỗng = mọi chủ đề",
    )
    part_counts: dict[str, int] | None = Field(
        None,
        description="Số câu cần cho từng dạng câu (phần); bỏ trống = đủ số câu theo "
        "cấu trúc đề của môn",
    )


class AutoPickLevelResult(AppBaseModel):
    level: str
    wanted: int = Field(description="Số câu cần theo tỉ lệ")
    picked: int = Field(description="Số câu thực chọn được ở mức này")
    available: int = Field(description="Số câu phù hợp có trong ngân hàng")


class AutoPickPartResult(AppBaseModel):
    question_type: str
    requested: int
    picked: int
    levels: list[AutoPickLevelResult]


class AutoPickResponse(AppBaseModel):
    # Theo thứ tự đưa vào đề: Phần I, II, III; trong mỗi phần từ dễ đến khó.
    questions: list[QuestionResponse]
    parts: list[AutoPickPartResult]
