import random
import uuid
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest

from src.app.core.exceptions import CustomAPIException
from src.app.schemas.exam_room.room_settings import RoomSettings
from src.app.services.paper_shuffle_service import answer_to_original
from src.app.services.student_exam_service import (
    build_exam_questions,
    display_labels,
    ensure_room_joinable,
    join_deadline,
    normalize_answer,
    normalize_room_code,
    password_matches,
    pick_paper,
    submission_deadline,
)

MC, TF, SA = "Trắc nghiệm", "Đúng/Sai", "Trả lời ngắn"
LABELS = ["A", "B", "C", "D"]

START = datetime(2026, 12, 30, 8, 0, tzinfo=UTC)
END = START + timedelta(hours=1)


def _room(closed_at: datetime | None = None, end: datetime = END):
    return SimpleNamespace(start_time=START, end_time=end, closed_at=closed_at)


def _code(fn, *args) -> str:
    with pytest.raises(CustomAPIException) as exc:
        fn(*args)
    return exc.value.code


# ---------------------------------------------------------------- mã phòng


def test_room_code_ignores_case_spaces_and_dashes():
    assert normalize_room_code(" ab3-k9 x ") == "AB3K9X"


# ---------------------------------------------------------------- hạn nộp


def test_deadline_is_duration_after_start_when_room_open_long_enough():
    started = START + timedelta(minutes=5)
    assert submission_deadline(started, 45, _room()) == started + timedelta(minutes=45)


def test_deadline_is_capped_by_room_end():
    started = START + timedelta(minutes=40)
    assert submission_deadline(started, 45, _room()) == END


def test_extending_room_end_extends_deadline_of_late_joiner():
    started = START + timedelta(minutes=40)
    extended = _room(end=END + timedelta(minutes=30))
    assert submission_deadline(started, 45, extended) == started + timedelta(minutes=45)


# ---------------------------------------------------------------- vào phòng


def test_join_deadline_defaults_to_room_end():
    assert join_deadline(_room(), RoomSettings(late_join_minutes=None)) == END


def test_join_deadline_uses_late_join_minutes_but_never_after_end():
    assert join_deadline(
        _room(), RoomSettings(late_join_minutes=15)
    ) == START + timedelta(minutes=15)
    assert join_deadline(_room(), RoomSettings(late_join_minutes=600)) == END


@pytest.mark.parametrize(
    ("room", "now", "settings", "code"),
    [
        (_room(), START - timedelta(minutes=1), RoomSettings(), "ROOM_NOT_STARTED"),
        (_room(), END, RoomSettings(), "ROOM_ENDED"),
        (
            _room(closed_at=START),
            START + timedelta(minutes=1),
            RoomSettings(),
            "ROOM_CLOSED",
        ),
        (
            _room(),
            START + timedelta(minutes=16),
            RoomSettings(late_join_minutes=15),
            "JOIN_TOO_LATE",
        ),
    ],
)
def test_room_not_joinable(room, now, settings, code):
    assert _code(ensure_room_joinable, room, settings, now) == code


def test_room_joinable_within_late_join_window():
    ensure_room_joinable(
        _room(), RoomSettings(late_join_minutes=15), START + timedelta(minutes=15)
    )


def test_password():
    assert password_matches(None, None)
    assert password_matches(None, "bất kỳ")
    assert password_matches("ab12", "ab12")
    assert not password_matches("ab12", "AB12")
    assert not password_matches("ab12", None)


def test_pick_paper_prefers_least_used_paper():
    a, b, c = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    rng = random.Random(0)
    assert pick_paper([(a, 3), (b, 1), (c, 2)], rng) == b
    picks = {pick_paper([(a, 0), (b, 0), (c, 5)], rng) for _ in range(50)}
    assert picks == {a, b}


# ---------------------------------------------------------------- câu trả lời


@pytest.mark.parametrize(
    ("q_type", "raw", "expected"),
    [
        (MC, " b ", "B"),
        (MC, "", None),
        (MC, None, None),
        (TF, "c_false, a_true", "A_TRUE,C_FALSE"),
        (TF, "A_TRUE,A_FALSE", "A_FALSE"),  # ý chọn sau cùng thắng
        (TF, " , ", None),
        (SA, "  -1,5 ", "-1,5"),
        (SA, "   ", None),
    ],
)
def test_normalize_answer(q_type, raw, expected):
    assert normalize_answer(q_type, raw, LABELS) == expected


@pytest.mark.parametrize(
    ("q_type", "raw"),
    [
        (MC, "E"),
        (MC, "AB"),
        (TF, "E_TRUE"),
        (TF, "A_YES"),
        (TF, "A"),
        (SA, "x" * 51),
    ],
)
def test_invalid_answer(q_type, raw):
    with pytest.raises(ValueError):
        normalize_answer(q_type, raw, LABELS)


def _question(**fields):
    base = {
        "id": uuid.uuid4(),
        "is_passage": False,
        "parent_id": None,
        "question_type": MC,
        "content": "Câu hỏi",
        "image_url": None,
        "options": {
            "A": {"content": "một", "image_url": None},
            "B": {"content": "hai", "image_url": None},
            "C": {"content": "ba", "image_url": None},
            "D": {"content": "bốn", "image_url": "https://img/d.png"},
        },
        "correct_answer": "A",
        "explanation": "Lời giải",
    }
    base.update(fields)
    return SimpleNamespace(**base)


def test_display_labels():
    shuffled = {"A": "C", "B": "A", "C": "D", "D": "B"}
    assert display_labels(_question(), shuffled) == LABELS
    assert display_labels(_question(options={"a": "x", "b": "y"}), {}) == ["A", "B"]
    assert display_labels(_question(options=None), {}) == LABELS


def test_shown_answer_is_stored_as_original_label():
    order = {"A": "C", "B": "A", "C": "D", "D": "B"}  # hiển thị -> gốc
    shown = normalize_answer(MC, "b", display_labels(_question(), order))
    assert answer_to_original(MC, shown, order) == "A"
    shown_tf = normalize_answer(TF, "A_TRUE,D_FALSE", LABELS)
    assert answer_to_original(TF, shown_tf, order) == "B_FALSE,C_TRUE"


def test_exam_questions_follow_paper_order_and_hide_answers():
    passage = _question(is_passage=True, content="Đoạn văn", options=None)
    child = _question(parent_id=passage.id)
    short = _question(question_type=SA, options={})
    slots = [
        (SimpleNamespace(option_order={}), passage),
        (SimpleNamespace(option_order={"A": "D", "B": "C", "C": "B", "D": "A"}), child),
        (SimpleNamespace(option_order={}), short),
    ]

    questions = build_exam_questions(slots)

    assert [q.number for q in questions] == [None, 1, 2]
    assert questions[0].options is None
    assert questions[1].parent_id == passage.id
    # Phương án theo thứ tự hiển thị: A trên mã đề là D gốc (có ảnh).
    assert questions[1].options["A"].content == "bốn"
    assert questions[1].options["A"].image_url == "https://img/d.png"
    assert questions[1].options["D"].content == "một"
    assert questions[2].options is None
    dumped = questions[1].model_dump()
    assert "correct_answer" not in dumped
    assert "explanation" not in dumped
