from pydantic import Field

from src.app.constant.statuses import ExamStatus
from src.app.schemas.base import AppBaseModel


class UpdateExamStatusSchema(AppBaseModel):
    status: ExamStatus = Field(..., description="draft, published hoặc archived")
