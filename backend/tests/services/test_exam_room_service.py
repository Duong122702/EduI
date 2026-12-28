import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from pydantic import ValidationError

from src.app.constant.codes import ExamRoomCodes
from src.app.constant.statuses import RoomStatus
from src.app.core.exceptions import CustomAPIException
from src.app.schemas.exam_room.create_room_schema import CreateRoomSchema
from src.app.schemas.exam_room.room_settings import RoomSettings
from src.app.services.exam_room_service import (
    ROOM_CODE_ALPHABET,
    ROOM_CODE_LENGTH,
    generate_room_code,
    room_status,
    validate_time_window,
)
from src.app.services.exam_service import ensure_exam_ready

NOW = datetime(2026, 12, 30, 8, 0, tzinfo=UTC)


def _room(start: datetime, end: datetime, closed_at: datetime | None = None):
    return SimpleNamespace(start_time=start, end_time=end, closed_at=closed_at)


def _payload(**overrides) -> dict:
    payload = {
        "examId": str(uuid.uuid4()),
        "name": "  Kiểm tra 15 phút  ",
        "startTime": "2026-12-30T08:00:00+07:00",
        "endTime": "2026-12-30T09:00:00+07:00",
    }
    payload.update(overrides)
    return payload


# --- trạng thái phòng -------------------------------------------------------


@pytest.mark.parametrize(
    ("now", "expected"),
    [
        (NOW - timedelta(minutes=1), RoomStatus.SCHEDULED),
        (NOW, RoomStatus.ONGOING),
        (NOW + timedelta(minutes=59), RoomStatus.ONGOING),
        (NOW + timedelta(hours=1), RoomStatus.ENDED),
    ],
)
def test_room_status_follows_time(now, expected):
    assert room_status(_room(NOW, NOW + timedelta(hours=1)), now) == expected


def test_closed_room_stays_closed_whatever_the_time():
    room = _room(NOW, NOW + timedelta(hours=1), closed_at=NOW + timedelta(minutes=10))
    assert room_status(room, NOW + timedelta(minutes=20)) == RoomStatus.CLOSED
    assert room_status(room, NOW + timedelta(hours=2)) == RoomStatus.CLOSED


# --- khung giờ ---------------------------------------------------------------


def test_time_window_accepts_start_slightly_in_the_past():
    validate_time_window(NOW - timedelta(minutes=4), NOW + timedelta(minutes=45), 45, NOW)


def _error_code(func, *args) -> str:
    with pytest.raises(CustomAPIException) as exc:
        func(*args)
    return exc.value.code


def test_time_window_rejects_start_in_the_past():
    code = _error_code(validate_time_window, NOW - timedelta(minutes=6), NOW + timedelta(hours=1), 45, NOW)
    assert code == ExamRoomCodes.START_IN_PAST


def test_time_window_must_fit_exam_duration():
    code = _error_code(validate_time_window, NOW, NOW + timedelta(minutes=44), 45, NOW)
    assert code == ExamRoomCodes.WINDOW_TOO_SHORT
    validate_time_window(NOW, NOW + timedelta(minutes=45), 45, NOW)


# --- mã phòng -----------------------------------------------------------------


def test_room_code_uses_unambiguous_characters():
    codes = {generate_room_code() for _ in range(200)}
    assert len(codes) > 190
    for code in codes:
        assert len(code) == ROOM_CODE_LENGTH
        assert set(code) <= set(ROOM_CODE_ALPHABET)
        assert not set(code) & set("01OIL")


# --- điều kiện đề ------------------------------------------------------------


def _question(*, answer: str = "A", is_passage: bool = False):
    return SimpleNamespace(id=uuid.uuid4(), correct_answer=answer, is_passage=is_passage)


def test_exam_ready_with_answers():
    ensure_exam_ready([_question(is_passage=True, answer=""), _question()])


def test_exam_with_only_passages_is_empty():
    assert _error_code(ensure_exam_ready, [_question(is_passage=True)]) == ExamRoomCodes.EXAM_EMPTY


def test_exam_with_missing_answer_lists_the_questions():
    missing = _question(answer="  ")
    with pytest.raises(CustomAPIException) as exc:
        ensure_exam_ready([_question(), missing])
    assert exc.value.code == ExamRoomCodes.EXAM_MISSING_ANSWER
    assert exc.value.details == {"question_ids": [str(missing.id)]}


# --- schema tạo phòng --------------------------------------------------------


def test_create_room_schema_defaults_and_normalization():
    data = CreateRoomSchema.model_validate(_payload(password="  "))
    assert data.name == "Kiểm tra 15 phút"
    assert data.password is None
    assert data.settings == RoomSettings()


def test_password_is_trimmed_and_length_checked():
    assert CreateRoomSchema.model_validate(_payload(password=" abcd ")).password == "abcd"
    with pytest.raises(ValidationError):
        CreateRoomSchema.model_validate(_payload(password="abc"))
    with pytest.raises(ValidationError):
        CreateRoomSchema.model_validate(_payload(password="x" * 33))


@pytest.mark.parametrize(
    "overrides",
    [
        {"endTime": "2026-12-30T08:00:00+07:00"},
        {"startTime": "2026-12-30T08:00:00"},  # thiếu múi giờ
        {"name": "   "},
    ],
    ids=["end-not-after-start", "naive-datetime", "blank-name"],
)
def test_invalid_room_payloads_are_rejected(overrides):
    with pytest.raises(ValidationError):
        CreateRoomSchema.model_validate(_payload(**overrides))


# --- cấu hình phòng ----------------------------------------------------------


def test_settings_accept_camel_case_and_store_snake_case():
    settings = RoomSettings.model_validate(
        {"numPapers": 4, "showScore": "never", "antiCheat": {"maxViolations": 5}}
    )
    stored = settings.to_db()
    assert stored["num_papers"] == 4
    assert stored["show_score"] == "never"
    assert stored["anti_cheat"]["max_violations"] == 5
    assert RoomSettings.from_db(stored) == settings


def test_settings_without_any_shuffle_force_single_paper():
    settings = RoomSettings(num_papers=4, shuffle_questions=False, shuffle_options=False)
    assert settings.num_papers == 1


def test_settings_from_old_rows_fill_defaults():
    assert RoomSettings.from_db(None) == RoomSettings()
    assert RoomSettings.from_db({"num_papers": 2}).show_answers == "after_end"


@pytest.mark.parametrize("value", [{"numPapers": 0}, {"numPapers": 25}, {"maxAttempts": 0}])
def test_settings_out_of_range_are_rejected(value):
    with pytest.raises(ValidationError):
        RoomSettings.model_validate(value)
