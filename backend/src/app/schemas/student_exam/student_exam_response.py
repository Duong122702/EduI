"""
Phòng thi và bài làm nhìn từ phía học sinh.
KHÔNG chứa mật khẩu phòng. Đáp án đúng, lời giải và điểm chỉ có sau khi nộp
và khi cấu hình phòng (show_score / show_answers) cho phép.
"""

import uuid
from datetime import datetime

from src.app.constant.statuses import ResultVisibility, RoomStatus, SubmissionStatus
from src.app.schemas.base import AppBaseModel


class StudentAntiCheat(AppBaseModel):
    """Luật rời trang của phòng mà học sinh cần biết trước khi làm bài."""

    max_violations: int
    auto_submit_on_exceed: bool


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
    # Bài nộp gần nhất (để xem lại kết quả).
    last_submission_id: uuid.UUID | None = None
    # null: phòng không ghi nhận rời trang.
    anti_cheat: StudentAntiCheat | None = None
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


class ReviewQuestion(ExamQuestion):
    """Câu hỏi khi xem lại bài (đã được công bố đáp án). Nhãn theo mã đề."""

    answer: str | None = None
    correct_answer: str | None = None
    explanation: str | None = None
    is_correct: bool | None = None
    # Đúng/Sai: số ý đúng / tổng số ý.
    correct_parts: int | None = None
    total_parts: int | None = None
    # Chỉ có khi được xem điểm.
    score: float | None = None
    max_score: float | None = None


class SubmissionResult(AppBaseModel):
    """Điểm của bài đã chấm (chỉ có khi được xem điểm)."""

    score: float
    max_score: float
    correct_count: int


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
    # Cấu hình công bố của phòng, để báo học sinh khi nào xem được.
    score_visibility: ResultVisibility = ResultVisibility.AFTER_SUBMIT
    answers_visibility: ResultVisibility = ResultVisibility.AFTER_END
    # Giờ kết thúc phòng (điểm / đáp án "sau khi phòng kết thúc").
    room_end_time: datetime | None = None
    # null: chưa chấm xong hoặc chưa được xem điểm.
    result: SubmissionResult | None = None
    # Rỗng: chưa được xem đáp án.
    review: list[ReviewQuestion] = []
    # null: phòng không ghi nhận rời trang.
    anti_cheat: StudentAntiCheat | None = None
    violation_count: int = 0
    # Bài bị nộp tự động vì rời trang quá số lần.
    auto_submitted: bool = False


class SaveAnswersResponse(AppBaseModel):
    saved_at: datetime
    deadline: datetime
    answered_count: int


class ViolationResponse(AppBaseModel):
    violation_count: int
    max_violations: int
    # True: lần này vượt quá số lần cho phép và bài đã bị nộp.
    auto_submitted: bool
    status: SubmissionStatus
