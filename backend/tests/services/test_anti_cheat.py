from datetime import UTC, datetime

import pytest

from src.app.schemas.exam_room.room_settings import AntiCheatSettings
from src.app.services.anti_cheat import (
    CheatEvent,
    auto_submitted,
    count_violations,
    exceeds_limit,
    log_entry,
    violation_times,
)
from src.app.services.student_exam_service import student_anti_cheat

T1 = datetime(2026, 12, 29, 8, 0, tzinfo=UTC)
T2 = datetime(2026, 12, 29, 8, 5, tzinfo=UTC)


def test_log_entry_shape():
    assert log_entry(CheatEvent.TAB_HIDDEN, T1) == {
        "type": "tab_hidden",
        "at": T1.isoformat(),
    }


def test_count_only_violation_events():
    logs = [
        log_entry(CheatEvent.TAB_HIDDEN, T1),
        log_entry(CheatEvent.WINDOW_BLUR, T2),
        log_entry(CheatEvent.AUTO_SUBMIT, T2),
    ]
    assert count_violations(logs) == 2
    assert auto_submitted(logs) is True
    assert violation_times(logs) == [T1, T2]


@pytest.mark.parametrize("logs", [None, [], [{"type": "other"}], ["rác", 3]])
def test_empty_or_unknown_logs(logs):
    assert count_violations(logs) == 0
    assert auto_submitted(logs) is False
    assert violation_times(logs) == []


def test_violation_times_skips_bad_timestamps():
    logs = [{"type": "tab_hidden", "at": "không phải giờ"}, {"type": "tab_hidden"}]
    assert count_violations(logs) == 2
    assert violation_times(logs) == []


@pytest.mark.parametrize(
    ("count", "expected"),
    [(1, False), (3, False), (4, True), (10, True)],
)
def test_exceeds_limit_means_more_than_max(count, expected):
    rules = AntiCheatSettings(max_violations=3, auto_submit_on_exceed=True)
    assert exceeds_limit(rules, count) is expected


def test_no_auto_submit_when_disabled():
    assert not exceeds_limit(AntiCheatSettings(auto_submit_on_exceed=False), 99)
    assert not exceeds_limit(AntiCheatSettings(detect_tab_switch=False), 99)


def test_student_anti_cheat_hidden_when_detection_off():
    assert student_anti_cheat(AntiCheatSettings(detect_tab_switch=False)) is None
    shown = student_anti_cheat(AntiCheatSettings(max_violations=5))
    assert shown is not None
    assert shown.max_violations == 5
    assert shown.auto_submit_on_exceed is True
