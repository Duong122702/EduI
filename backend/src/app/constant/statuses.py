import enum


class ExamStatus(enum.StrEnum):
    """Vòng đời của đề. Chỉ đề `published` mới mở phòng thi được."""

    DRAFT = "draft"
    PUBLISHED = "published"
    ARCHIVED = "archived"


class SubmissionStatus(enum.StrEnum):
    """Khớp CHECK `submissions_status_check` trên DB."""

    DOING = "doing"
    SUBMITTED = "submitted"
    GRADED = "graded"


# Giá trị cũ frontend từng gửi khi tạo đề (AddExam gửi "Uncompleted",
# Models/exams.model.ts dùng nhãn tiếng Việt). Đổi về trạng thái chuẩn.
_LEGACY_EXAM_STATUS: dict[str, ExamStatus] = {
    "uncompleted": ExamStatus.DRAFT,
    "bản nháp": ExamStatus.DRAFT,
    "inactive": ExamStatus.DRAFT,
    "completed": ExamStatus.PUBLISHED,
    "chốt đề": ExamStatus.PUBLISHED,
    "active": ExamStatus.PUBLISHED,
}


def resolve_exam_status(value: str | None) -> ExamStatus | None:
    """Trạng thái chuẩn của `value` (nhận cả giá trị cũ), None nếu không nhận ra."""
    if not value:
        return None
    key = " ".join(value.casefold().split())
    try:
        return ExamStatus(key)
    except ValueError:
        return _LEGACY_EXAM_STATUS.get(key)


class RoomStatus(enum.StrEnum):
    """Trạng thái phòng, suy ra từ thời gian (không lưu trong DB)."""

    SCHEDULED = "scheduled"  # chưa tới giờ bắt đầu
    ONGOING = "ongoing"  # đang trong giờ thi
    ENDED = "ended"  # đã qua giờ kết thúc
    CLOSED = "closed"  # giáo viên đóng sớm (closed_at có giá trị)


class ResultVisibility(enum.StrEnum):
    """Khi nào học sinh được xem điểm / đáp án."""

    NEVER = "never"
    AFTER_SUBMIT = "after_submit"
    AFTER_END = "after_end"
