import uuid
from datetime import datetime

from src.app.constant.statuses import RoomStatus
from src.app.schemas.base import AppBaseModel
from src.app.schemas.exam_room.room_settings import RoomSettings


class RoomResponse(AppBaseModel):
    """
    Phòng thi nhìn từ phía giáo viên chủ phòng.
    Có password: KHÔNG dùng schema này cho API của học sinh.
    """

    id: uuid.UUID
    exam_id: uuid.UUID
    exam_title: str
    subject: str
    duration: int
    name: str
    room_code: str
    password: str | None
    start_time: datetime
    end_time: datetime
    closed_at: datetime | None
    created_at: datetime | None
    status: RoomStatus
    settings: RoomSettings
    paper_count: int = 0
    # Số học sinh đã vào phòng / đã nộp bài.
    participant_count: int = 0
    submitted_count: int = 0


class RoomListResponse(AppBaseModel):
    rooms: list[RoomResponse]
    total: int


class PaperSummary(AppBaseModel):
    id: uuid.UUID
    paper_code: str
    question_count: int


class RoomDetailResponse(RoomResponse):
    papers: list[PaperSummary] = []
