from pydantic import BaseModel, ConfigDict, Field


class QuestionFilterParams(BaseModel):
    """
    Query params lọc câu hỏi. Dùng tên snake_case (không alias camelCase như
    AppBaseModel) vì frontend gửi `question_type`, `is_passage`... trên URL.
    """

    model_config = ConfigDict(extra="ignore")

    subject: str | None = Field(None, description="Lọc theo môn học")
    topic: str | None = Field(None, description="Lọc theo chủ đề")
    content: str | None = Field(None, description="Lọc theo nội dung câu hỏi")
    source_label: str | None = Field(None, description="Lọc theo số thứ tự câu hỏi")
    score_weight: float | None = Field(None, description="Lọc theo số điểm của câu hỏi")
    level: str | None = Field(None, description="Lọc theo mức độ khó của câu hỏi")
    question_type: str | None = Field(
        None,
        description="Lọc theo loại câu hỏi (tên tiếng Việt hoặc slug: multiple-choice, "
        "true-false, short-answer, passage)",
    )
    is_passage: bool | None = Field(None, description="Lọc đoạn văn chung / câu thường")
