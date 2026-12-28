import uuid

from pydantic import Field

from src.app.constant.statuses import RoomStatus
from src.app.schemas.base import AppBaseModel


class RoomFilter(AppBaseModel):
    exam_id: uuid.UUID | None = Field(None, description="Chỉ lấy phòng của đề này")
    status: RoomStatus | None = Field(None, description="Lọc theo trạng thái phòng")
    search: str | None = Field(None, description="Tìm theo tên phòng hoặc mã phòng")
