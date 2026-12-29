"""
Ghi nhận học sinh rời khỏi trang làm bài (chuyển tab, thu nhỏ cửa sổ, chuyển
sang ứng dụng khác) theo cấu hình anti_cheat của phòng.

Mỗi lần rời trang là một dòng trong submissions.cheat_logs (jsonb):
    {"type": "tab_hidden" | "window_blur", "at": "<giờ server, ISO>"}
Khi vượt quá max_violations và phòng bật auto_submit_on_exceed, bài bị nộp
ngay và có thêm một dòng {"type": "auto_submit", "at": ...}.

Trình duyệt là bên phát hiện nên học sinh cố tình chặn request vẫn lách được;
đây là công cụ răn đe và để giáo viên xem lại, không phải bằng chứng tuyệt đối.
"""

import enum
from collections.abc import Iterable, Mapping
from datetime import datetime

from src.app.schemas.exam_room.room_settings import AntiCheatSettings


class CheatEvent(enum.StrEnum):
    TAB_HIDDEN = "tab_hidden"  # chuyển tab, thu nhỏ, chuyển ứng dụng (mobile)
    WINDOW_BLUR = "window_blur"  # cửa sổ khác được focus (vẫn nhìn thấy trang)
    AUTO_SUBMIT = "auto_submit"  # hệ thống nộp bài vì vượt quá số lần


VIOLATION_EVENTS = frozenset({CheatEvent.TAB_HIDDEN, CheatEvent.WINDOW_BLUR})
# Chặn một bài làm bị ghi log vô hạn (request lặp, client lỗi).
MAX_LOGGED_VIOLATIONS = 200


def _type(entry: object) -> str | None:
    return entry.get("type") if isinstance(entry, Mapping) else None


def violation_times(logs: Iterable[object] | None) -> list[datetime]:
    """Các lần rời trang, theo thứ tự ghi nhận."""
    times: list[datetime] = []
    for entry in logs or ():
        if _type(entry) in VIOLATION_EVENTS:
            try:
                times.append(datetime.fromisoformat(str(entry["at"])))
            except (KeyError, ValueError):
                continue
    return times


def count_violations(logs: Iterable[object] | None) -> int:
    return sum(1 for entry in logs or () if _type(entry) in VIOLATION_EVENTS)


def auto_submitted(logs: Iterable[object] | None) -> bool:
    """Bài bị hệ thống nộp vì rời trang quá số lần."""
    return any(_type(entry) == CheatEvent.AUTO_SUBMIT for entry in logs or ())


def exceeds_limit(settings: AntiCheatSettings, violations: int) -> bool:
    """Lần vi phạm này có làm bài bị nộp không ("tối đa N lần, vượt quá thì nộp")."""
    return (
        settings.detect_tab_switch
        and settings.auto_submit_on_exceed
        and violations > settings.max_violations
    )


def log_entry(event: CheatEvent, at: datetime) -> dict[str, str]:
    return {"type": event.value, "at": at.isoformat()}
