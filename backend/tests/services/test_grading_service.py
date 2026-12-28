from decimal import Decimal
from types import SimpleNamespace
from uuid import uuid4

import pytest

from src.app.constant.statuses import ResultVisibility, RoomStatus
from src.app.services.grading_service import (
    grade_answer,
    normalize_short_answer,
    parse_true_false,
    result_visible,
    round_score,
    true_false_ratio,
)
from src.app.services.student_exam_service import build_review

MC = "Trắc nghiệm"
TF = "Đúng/Sai"
SA = "Trả lời ngắn"
TF_KEY = "A_TRUE,B_FALSE,C_TRUE,D_TRUE"


# ---------------------------------------------------------------- Trắc nghiệm


def test_multiple_choice_correct_gets_full_weight():
    graded = grade_answer(MC, "B", "B", 0.25)
    assert graded.is_correct is True
    assert graded.score == Decimal("0.25")


def test_multiple_choice_is_case_insensitive():
    assert grade_answer(MC, "b", " B ", 0.25).is_correct is True


@pytest.mark.parametrize("selected", ["A", None, ""])
def test_multiple_choice_wrong_or_blank_gets_zero(selected):
    graded = grade_answer(MC, "B", selected, 0.25)
    assert graded.is_correct is False
    assert graded.score == 0


def test_missing_correct_answer_never_scores():
    assert grade_answer(MC, "", "A", 0.25).score == 0


# ------------------------------------------------------------------- Đúng/Sai


@pytest.mark.parametrize(
    ("selected", "correct_parts", "score"),
    [
        ("A_TRUE,B_FALSE,C_TRUE,D_TRUE", 4, Decimal("1")),
        ("A_TRUE,B_FALSE,C_TRUE,D_FALSE", 3, Decimal("0.5")),
        ("A_TRUE,B_FALSE,C_FALSE,D_FALSE", 2, Decimal("0.25")),
        ("A_TRUE,B_TRUE,C_FALSE,D_FALSE", 1, Decimal("0.1")),
        ("A_FALSE,B_TRUE,C_FALSE,D_FALSE", 0, Decimal("0")),
    ],
)
def test_true_false_scale(selected, correct_parts, score):
    graded = grade_answer(TF, TF_KEY, selected, 1.0)
    assert graded.correct_parts == correct_parts
    assert graded.total_parts == 4
    assert graded.score == score
    assert graded.is_correct is (correct_parts == 4)


def test_true_false_blank_statements_count_as_wrong():
    # Chỉ chọn 2 ý (đều đúng), 2 ý bỏ trống -> 2/4 ý đúng.
    graded = grade_answer(TF, TF_KEY, "A_TRUE,C_TRUE", 1.0)
    assert graded.correct_parts == 2
    assert graded.score == Decimal("0.25")


def test_true_false_unanswered_gets_zero():
    graded = grade_answer(TF, TF_KEY, None, 1.0)
    assert graded.correct_parts == 0
    assert graded.score == 0


def test_true_false_scales_with_weight():
    graded = grade_answer(TF, TF_KEY, "A_TRUE,B_FALSE,C_TRUE,D_FALSE", 2)
    assert graded.score == Decimal("1.0")


def test_true_false_answer_order_does_not_matter():
    graded = grade_answer(TF, TF_KEY, "D_TRUE,c_true,B_FALSE,A_TRUE", 1)
    assert graded.is_correct is True


def test_true_false_all_correct_with_fewer_statements_is_full_score():
    assert true_false_ratio(3, 3) == 1
    assert true_false_ratio(2, 3) == Decimal("0.25")


def test_parse_true_false_skips_bad_parts():
    assert parse_true_false("A_TRUE, b_false,C_MAYBE,,") == {"A": True, "B": False}


# --------------------------------------------------------------- Trả lời ngắn


@pytest.mark.parametrize(
    ("correct", "selected"),
    [
        ("0.66", "0,66"),
        ("0.66", ".66"),
        ("17.2", "17.20"),
        ("3412", " 3412 "),
        ("-2.5", "-2,5"),
        ("12", "12.0"),
        ("Fe", "fe"),
        ("CO2", "C O 2"),
    ],
)
def test_short_answer_matches(correct, selected):
    graded = grade_answer(SA, correct, selected, 0.25)
    assert graded.is_correct is True
    assert graded.score == Decimal("0.25")


@pytest.mark.parametrize(
    ("correct", "selected"),
    [("0.66", "0.67"), ("1256", "1,256"), ("17.2", "172"), ("Fe", "Cu")],
)
def test_short_answer_mismatches(correct, selected):
    assert grade_answer(SA, correct, selected, 0.25).score == 0


def test_normalize_short_answer_rejects_nan_as_number():
    assert normalize_short_answer("NaN") == "nan"


# --------------------------------------------------------------------- Khác


def test_weight_from_float_has_no_binary_noise():
    graded = grade_answer(MC, "A", "A", 0.1)
    assert graded.score == Decimal("0.1")


def test_round_score():
    assert round_score(Decimal("7.345")) == 7.35
    assert round_score(None) is None


@pytest.mark.parametrize(
    ("visibility", "room_state", "expected"),
    [
        (ResultVisibility.NEVER, RoomStatus.ENDED, False),
        (ResultVisibility.AFTER_SUBMIT, RoomStatus.ONGOING, True),
        (ResultVisibility.AFTER_END, RoomStatus.ONGOING, False),
        (ResultVisibility.AFTER_END, RoomStatus.ENDED, True),
        (ResultVisibility.AFTER_END, RoomStatus.CLOSED, True),
    ],
)
def test_result_visible(visibility, room_state, expected):
    assert result_visible(visibility, room_state, finished=True) is expected


def test_result_never_visible_before_finishing():
    assert (
        result_visible(ResultVisibility.AFTER_SUBMIT, RoomStatus.ONGOING, False)
        is False
    )


def _question(question_type, correct, weight, options=None, **extra):
    return SimpleNamespace(
        id=uuid4(),
        is_passage=False,
        parent_id=None,
        question_type=question_type,
        content="?",
        image_url=None,
        options=options,
        correct_answer=correct,
        score_weight=weight,
        explanation=extra.get("explanation"),
    )


def test_build_review_uses_paper_labels_and_hides_scores_when_asked():
    options = {k: {"content": k} for k in "ABCD"}
    mc = _question(MC, "D", 0.25, options, explanation="vì D")
    tf = _question(TF, TF_KEY, 1.0, options)
    # Trên mã đề: phương án hiển thị "A" là phương án gốc "D", v.v.
    order = {"A": "D", "B": "C", "C": "B", "D": "A"}
    slots = [
        (SimpleNamespace(option_order=order), mc),
        (SimpleNamespace(option_order=order), tf),
    ]
    stored = {
        mc.id: SimpleNamespace(selected_answer="D"),
        tf.id: SimpleNamespace(selected_answer="A_TRUE,B_FALSE,C_TRUE,D_FALSE"),
    }

    review = build_review(slots, stored, with_scores=True)
    assert review[0].answer == "A"
    assert review[0].correct_answer == "A"
    assert review[0].is_correct is True
    assert review[0].explanation == "vì D"
    assert review[0].score == 0.25
    assert review[1].correct_parts == 3
    assert review[1].score == 0.5
    # Đáp án Đúng/Sai đổi về nhãn hiển thị: gốc D_TRUE -> hiển thị A_TRUE.
    assert review[1].correct_answer == "A_TRUE,B_TRUE,C_FALSE,D_TRUE"

    hidden = build_review(slots, stored, with_scores=False)
    assert hidden[1].score is None and hidden[1].max_score is None
    assert hidden[1].correct_parts == 3


def test_build_review_unanswered_question():
    mc = _question(MC, "B", 0.25, {k: {"content": k} for k in "ABCD"})
    review = build_review(
        [(SimpleNamespace(option_order={}), mc)], {}, with_scores=True
    )
    assert review[0].answer is None
    assert review[0].correct_answer == "B"
    assert review[0].is_correct is False
    assert review[0].score == 0
