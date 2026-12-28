from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest

from src.app.constant.codes import ExamRoomCodes
from src.app.core.exceptions import CustomAPIException
from src.app.schemas.exam_room.room_settings import RoomSettings
from src.app.schemas.exam_room.update_room_schema import UpdateRoomSchema
from src.app.services.exam_room_service import plan_room_update

START = datetime(2026, 12, 30, 8, 0, tzinfo=UTC)
END = START + timedelta(hours=1)
DURATION = 45

BEFORE = START - timedelta(hours=2)  # phòng chưa bắt đầu
DURING = START + timedelta(minutes=10)  # đang thi
AFTER = END + timedelta(minutes=1)  # đã kết thúc

SETTINGS = RoomSettings(num_papers=4, late_join_minutes=None).to_db()


def _room(closed_at: datetime | None = None):
    return SimpleNamespace(
        name="Giữa kỳ",
        start_time=START,
        end_time=END,
        closed_at=closed_at,
        password="1234",
        settings=dict(SETTINGS),
    )


def _update(**payload) -> UpdateRoomSchema:
    return UpdateRoomSchema.model_validate(payload)


def _settings(**changes) -> dict:
    data = RoomSettings.from_db(SETTINGS).model_dump(by_alias=True, mode="json")
    data.update(changes)
    return data


def _iso(value: datetime) -> str:
    return value.isoformat()


def _error(room, data, now) -> CustomAPIException:
    with pytest.raises(CustomAPIException) as exc:
        plan_room_update(room, data, DURATION, now)
    return exc.value


# --- trường luôn sửa được ----------------------------------------------------


@pytest.mark.parametrize("now", [BEFORE, DURING, AFTER])
def test_name_and_result_visibility_editable_in_any_status(now):
    data = _update(name="Giữa kỳ (đổi tên)", settings=_settings(showScore="never"))
    plan = plan_room_update(_room(), data, DURATION, now)
    assert plan.values["name"] == "Giữa kỳ (đổi tên)"
    assert plan.values["settings"]["show_score"] == "never"
    assert not plan.regenerate_papers


def test_closed_room_still_allows_renaming():
    room = _room(closed_at=DURING)
    plan = plan_room_update(room, _update(name="Đã đóng"), DURATION, DURING)
    assert plan.values == {"name": "Đã đóng"}


def test_unchanged_values_are_not_written_even_if_locked():
    # Form gửi lại nguyên cấu hình và giờ cũ của phòng đã kết thúc: không lỗi.
    data = _update(
        name="Giữa kỳ",
        startTime=_iso(START),
        endTime=_iso(END),
        password="1234",
        settings=_settings(),
    )
    plan = plan_room_update(_room(), data, DURATION, AFTER)
    assert plan.values == {}
    assert not plan.regenerate_papers


# --- phòng chưa bắt đầu -------------------------------------------------------


def test_scheduled_room_can_move_time_and_change_password():
    data = _update(
        startTime=_iso(START + timedelta(days=1)),
        endTime=_iso(END + timedelta(days=1)),
        password=None,
    )
    plan = plan_room_update(_room(), data, DURATION, BEFORE)
    assert plan.values["start_time"] == START + timedelta(days=1)
    assert plan.values["password"] is None


def test_scheduled_room_shuffle_change_regenerates_papers():
    data = _update(settings=_settings(numPapers=2))
    plan = plan_room_update(_room(), data, DURATION, BEFORE)
    assert plan.regenerate_papers
    assert plan.values["settings"]["num_papers"] == 2


def test_scheduled_room_window_still_checked():
    data = _update(endTime=_iso(START + timedelta(minutes=30)))
    assert _error(_room(), data, BEFORE).code == ExamRoomCodes.WINDOW_TOO_SHORT


def test_scheduled_room_cannot_move_start_into_the_past():
    data = _update(startTime=_iso(BEFORE - timedelta(hours=1)))
    assert _error(_room(), data, BEFORE).code == ExamRoomCodes.START_IN_PAST


# --- phòng đang thi -----------------------------------------------------------


def test_ongoing_room_can_extend_end_time_and_change_late_join():
    data = _update(
        endTime=_iso(END + timedelta(minutes=15)),
        password="9999",
        settings=_settings(lateJoinMinutes=20),
    )
    plan = plan_room_update(_room(), data, DURATION, DURING)
    assert plan.values["end_time"] == END + timedelta(minutes=15)
    assert plan.values["password"] == "9999"
    assert plan.values["settings"]["late_join_minutes"] == 20


def test_ongoing_room_cannot_shorten_end_time():
    data = _update(endTime=_iso(END - timedelta(minutes=5)))
    assert _error(_room(), data, DURING).code == ExamRoomCodes.END_TIME_SHORTENED


@pytest.mark.parametrize(
    ("payload", "field"),
    [
        ({"startTime": _iso(START + timedelta(minutes=5))}, "startTime"),
        ({"settings": _settings(shuffleOptions=False)}, "papers"),
        ({"settings": _settings(numPapers=6)}, "papers"),
        (
            {"settings": _settings(antiCheat={"detectTabSwitch": False})},
            "rules",
        ),
    ],
)
def test_ongoing_room_locks_start_papers_and_rules(payload, field):
    error = _error(_room(), _update(**payload), DURING)
    assert error.code == ExamRoomCodes.ROOM_FIELD_LOCKED
    assert error.details["fields"] == [field]
    assert error.message.startswith("Phòng đang thi")


# --- phòng đã kết thúc / đã đóng ----------------------------------------------


@pytest.mark.parametrize("closed", [False, True])
def test_finished_room_cannot_be_reopened_or_reconfigured(closed):
    room = _room(closed_at=DURING if closed else None)
    now = DURING + timedelta(minutes=1) if closed else AFTER
    data = _update(
        endTime=_iso(END + timedelta(hours=1)),
        password="5678",
        settings=_settings(lateJoinMinutes=5),
    )
    error = _error(room, data, now)
    assert error.code == ExamRoomCodes.ROOM_FIELD_LOCKED
    assert error.details["fields"] == ["endTime", "password", "lateJoinMinutes"]


# --- schema ---------------------------------------------------------------------


@pytest.mark.parametrize("field", ["name", "startTime", "endTime", "settings"])
def test_update_schema_rejects_null_for_required_fields(field):
    with pytest.raises(ValueError):
        _update(**{field: None})


def test_update_schema_keeps_track_of_sent_fields():
    data = _update(password="")
    assert data.model_fields_set == {"password"}
    assert data.password is None
