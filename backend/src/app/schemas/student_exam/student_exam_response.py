"""
Phòng thi và bài làm nhìn từ phía học sinh.
KHÔNG chứa mật khẩu phòng, đáp án đúng hay lời giải.
"""

import uuid
from datetime import datetime

from src.app.constant.statuses import RoomStatus, SubmissionStatus
from src.app.schemas.base import AppBaseModel


class RoomLookupResponse(AppBaseModel):
    room_code: str
    name: str
    exam_title: str
    subject: str
    duration: int
    question_count: int
    start_time: datetime
    end_time: datetime
    # Sau thời điểm này không vào phòng được nữa (late_join_minutes hoặc giờ kết thúc).
    join_deadline: datetime
    status: RoomStatus
    requires_password: bool
    max_attempts: int
    # Số lượt đã nộp của học sinh đang đăng nhập.
    attempts_used: int
    # Bài đang làm dở (vào lại không cần mật khẩu).
    active_submission_id: uuid.UUID | None
    server_time: datetime


class JoinRoomResponse(AppBaseModel):
    submission_id: uuid.UUID
    # True: vào lại bài đang làm dở, không tạo lượt mới.
    resumed: bool


class ExamOption(AppBaseModel):
    content: str
    image_url: str | None = None


class ExamQuestion(AppBaseModel):
    id: uuid.UUID
    # Số thứ tự câu trên mã đề (1, 2, ...); đoạn văn chung không có số.
    number: int | None
    is_passage: bool
    parent_id: uuid.UUID | None
    question_type: str
    content: str
    image_url: str | None
    # Theo thứ tự hiển thị của mã đề; null với trả lời ngắn / đoạn văn.
    options: dict[str, ExamOption] | None


class SubmissionResponse(AppBaseModel):
    id: uuid.UUID
    status: SubmissionStatus
    room_name: str
    room_code: str
    exam_title: str
    subject: str
    duration: int
    paper_code: str
    started_at: datetime
    # Hạn nộp: min(giờ vào + thời lượng, giờ kết thúc phòng).
    deadline: datetime
    submitted_at: datetime | None
    server_time: datetime
    question_count: int
    answered_count: int
    # Chỉ có khi bài đang làm; nộp rồi thì rỗng.
    questions: list[ExamQuestion] = []
    # question_id -> câu trả lời theo nhãn hiển thị của mã đề.
    answers: dict[str, str] = {}


class SaveAnswersResponse(AppBaseModel):
    saved_at: datetime
    deadline: datetime
    answered_count: int
