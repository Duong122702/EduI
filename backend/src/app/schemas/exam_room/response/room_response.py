import uuid
from datetime import datetime

from src.app.constant.statuses import RoomStatus, SubmissionStatus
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


class RoomSubmissionItem(AppBaseModel):
    """Một bài làm trong bảng điểm của phòng."""

    id: uuid.UUID
    student_id: uuid.UUID
    student_name: str | None
    student_email: str
    # Lượt thứ mấy của học sinh này trong phòng (1, 2, ...).
    attempt: int
    paper_code: str
    status: SubmissionStatus
    started_at: datetime
    submitted_at: datetime | None
    answered_count: int
    correct_count: int
    # null khi bài chưa nộp / chưa chấm.
    score: float | None
    # Số lần rời trang làm bài và thời điểm từng lần.
    violation_count: int = 0
    violation_times: list[datetime] = []
    # Bài bị nộp tự động vì rời trang quá số lần.
    auto_submitted: bool = False


class ScoreStats(AppBaseModel):
    """Thống kê trên các bài đã chấm (mỗi bài một dòng, kể cả nhiều lượt)."""

    graded_count: int
    average: float | None
    highest: float | None
    lowest: float | None


class RoomSubmissionsResponse(AppBaseModel):
    max_score: float
    question_count: int
    stats: ScoreStats
    submissions: list[RoomSubmissionItem]
