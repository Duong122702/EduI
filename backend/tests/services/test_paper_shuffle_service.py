import uuid

import pytest

from src.app.services.paper_shuffle_service import (
    MAX_PAPERS,
    ShuffleConfig,
    ShuffleItem,
    answer_to_display,
    answer_to_original,
    display_options,
    generate_papers,
)

MC = "Trắc nghiệm"
TF = "Đúng/Sai"
SA = "Trả lời ngắn"


def _options(*contents: str) -> dict:
    return {
        label: {"content": content, "image_url": None}
        for label, content in zip("ABCD", contents, strict=False)
    }


def _item(question_type: str, *, options: object = None, is_passage: bool = False,
          parent: ShuffleItem | None = None) -> ShuffleItem:
    if options is None and question_type in (MC, TF) and not is_passage:
        options = _options("một", "hai", "ba", "bốn")
    return ShuffleItem(
        exam_question_id=uuid.uuid4(),
        question_id=uuid.uuid4(),
        question_type=question_type,
        is_passage=is_passage,
        parent_id=parent.question_id if parent else None,
        options=options,
    )


def _standard_exam() -> list[ShuffleItem]:
    """Cấu trúc đề kiểu mới: 18 trắc nghiệm, 4 đúng/sai, 6 trả lời ngắn."""
    return [_item(MC) for _ in range(18)] + [_item(TF) for _ in range(4)] + [
        _item(SA) for _ in range(6)
    ]


def _types_in_paper(paper, items):
    by_id = {item.exam_question_id: item for item in items}
    return [by_id[slot.exam_question_id].question_type for slot in paper.slots]


def _ids(paper):
    return [slot.exam_question_id for slot in paper.slots]


# --- cấu trúc mã đề -----------------------------------------------------------


def test_each_paper_contains_every_question_once_with_orders_1_to_n():
    items = _standard_exam()
    papers = generate_papers(items, ShuffleConfig(num_papers=4), seed="room-1")

    assert len(papers) == 4
    for paper in papers:
        assert sorted(_ids(paper)) == sorted(item.exam_question_id for item in items)
        assert [slot.question_order for slot in paper.slots] == list(range(1, len(items) + 1))


def test_questions_never_leave_their_section():
    items = _standard_exam()
    for paper in generate_papers(items, ShuffleConfig(num_papers=6), seed="room-1"):
        assert _types_in_paper(paper, items) == [item.question_type for item in items]


def test_sections_follow_the_exam_layout_even_when_types_repeat():
    items = [_item(MC), _item(MC), _item(SA), _item(MC), _item(MC)]
    for paper in generate_papers(items, ShuffleConfig(num_papers=5), seed="s"):
        ids = _ids(paper)
        assert ids[2] == items[2].exam_question_id
        assert set(ids[:2]) == {items[0].exam_question_id, items[1].exam_question_id}


def test_passage_stays_right_before_its_children_in_original_order():
    passage = _item(MC, is_passage=True)
    children = [_item(MC, parent=passage) for _ in range(3)]
    items = [_item(MC) for _ in range(5)] + [passage, *children] + [_item(MC) for _ in range(5)]

    for paper in generate_papers(items, ShuffleConfig(num_papers=8), seed="english"):
        ids = _ids(paper)
        start = ids.index(passage.exam_question_id)
        assert ids[start + 1:start + 4] == [child.exam_question_id for child in children]


def test_child_listed_after_other_questions_still_joins_its_passage():
    passage = _item(MC, is_passage=True)
    first = _item(MC, parent=passage)
    other = _item(MC)
    late_child = _item(MC, parent=passage)
    items = [passage, first, other, late_child]

    for paper in generate_papers(items, ShuffleConfig(num_papers=3), seed="x"):
        ids = _ids(paper)
        start = ids.index(passage.exam_question_id)
        assert ids[start:start + 3] == [
            passage.exam_question_id, first.exam_question_id, late_child.exam_question_id
        ]


def test_child_without_its_passage_in_exam_is_a_normal_question():
    orphan = _item(MC, parent=_item(MC, is_passage=True))
    items = [_item(MC), orphan, _item(MC)]
    papers = generate_papers(items, ShuffleConfig(num_papers=2), seed="x")
    assert all(orphan.exam_question_id in _ids(paper) for paper in papers)


# --- seed và sự khác nhau giữa các mã đề -----------------------------------


def test_same_seed_gives_same_papers():
    items = _standard_exam()
    config = ShuffleConfig(num_papers=4)
    assert generate_papers(items, config, seed="room-1") == generate_papers(
        items, config, seed="room-1"
    )


def test_different_seed_gives_different_papers():
    items = _standard_exam()
    config = ShuffleConfig(num_papers=4)
    assert generate_papers(items, config, seed="room-1") != generate_papers(
        items, config, seed="room-2"
    )


def test_papers_in_a_room_are_distinct():
    items = _standard_exam()
    papers = generate_papers(items, ShuffleConfig(num_papers=MAX_PAPERS), seed="room-1")
    signatures = {
        tuple((s.exam_question_id, tuple(sorted(s.option_order.items()))) for s in p.slots)
        for p in papers
    }
    assert len(signatures) == MAX_PAPERS


def test_paper_codes_are_distinct_three_digit_numbers():
    papers = generate_papers(_standard_exam(), ShuffleConfig(num_papers=MAX_PAPERS), seed="r")
    codes = [paper.paper_code for paper in papers]
    assert len(set(codes)) == MAX_PAPERS
    assert all(code.isdigit() and len(code) == 3 for code in codes)
    assert codes == sorted(codes)


def test_too_few_ways_to_shuffle_still_returns_requested_papers():
    items = [_item(SA)]
    papers = generate_papers(items, ShuffleConfig(num_papers=3), seed="r")
    assert len(papers) == 3
    assert all(_ids(paper) == [items[0].exam_question_id] for paper in papers)


# --- tắt trộn ---------------------------------------------------------------


def test_no_shuffle_keeps_original_order_and_options():
    items = _standard_exam()
    config = ShuffleConfig(num_papers=2, shuffle_questions=False, shuffle_options=False)
    for paper in generate_papers(items, config, seed="r"):
        assert _ids(paper) == [item.exam_question_id for item in items]
        assert all(slot.option_order == {} for slot in paper.slots)


def test_shuffle_options_only_keeps_question_order():
    items = _standard_exam()
    config = ShuffleConfig(num_papers=2, shuffle_questions=False, shuffle_options=True)
    papers = generate_papers(items, config, seed="r")
    assert all(_ids(paper) == [item.exam_question_id for item in items] for paper in papers)
    assert any(slot.option_order for paper in papers for slot in paper.slots)


# --- trộn đáp án ------------------------------------------------------------


def _option_order_of(item: ShuffleItem, seed: str = "r") -> dict:
    paper = generate_papers([item], ShuffleConfig(num_papers=1), seed=seed)[0]
    return paper.slots[0].option_order


@pytest.mark.parametrize("question_type", [MC, TF])
def test_option_order_is_a_permutation_of_option_labels(question_type):
    item = _item(question_type)
    order = _option_order_of(item)
    assert sorted(order) == ["A", "B", "C", "D"]
    assert sorted(order.values()) == ["A", "B", "C", "D"]


@pytest.mark.parametrize(
    "item",
    [
        _item(SA),
        _item(MC, is_passage=True),
        _item(MC, options={}),
        _item(MC, options="null"),
        _item(MC, options={"A": {"content": "chỉ một phương án"}}),
    ],
    ids=["short-answer", "passage", "empty-options", "scalar-options", "single-option"],
)
def test_questions_without_shufflable_options_get_empty_option_order(item):
    assert _option_order_of(item) == {}


@pytest.mark.parametrize(
    "content",
    ["Cả A và B đều đúng", "Tất cả các đáp án trên", "A, C", "All of the above", "Both"],
)
def test_options_referring_to_other_options_are_not_shuffled(content):
    item = _item(MC, options=_options("x", "y", "z", content))
    assert _option_order_of(item) == {}


def test_lowercase_letters_in_options_do_not_block_shuffling():
    item = _item(MC, options=_options("$a, b > 0$", "$a < 0$", "$b = 1$", "$a = b$"))
    assert _option_order_of(item) != {}


# --- đổi nhãn câu trả lời ---------------------------------------------------


ORDER = {"A": "C", "B": "A", "C": "D", "D": "B"}  # hiển thị -> gốc


def test_multiple_choice_answer_maps_to_original_label_and_back():
    assert answer_to_original(MC, "a", ORDER) == "C"
    assert answer_to_display(MC, "C", ORDER) == "A"


def test_true_false_answer_maps_each_statement_and_sorts_by_original_label():
    displayed = "A_TRUE,B_FALSE,C_TRUE,D_FALSE"
    original = answer_to_original(TF, displayed, ORDER)
    assert original == "A_FALSE,B_FALSE,C_TRUE,D_TRUE"
    assert answer_to_display(TF, original, ORDER) == displayed


def test_partial_true_false_answer_is_kept_partial():
    assert answer_to_original(TF, "B_true", ORDER) == "A_TRUE"


def test_short_answer_and_unshuffled_answers_are_unchanged():
    assert answer_to_original(SA, "0.66", ORDER) == "0.66"
    assert answer_to_original(MC, "B", {}) == "B"
    assert answer_to_original(MC, None, ORDER) is None


@pytest.mark.parametrize(
    ("question_type", "answer"), [(MC, "E"), (TF, "E_TRUE"), (TF, "A_MAYBE")]
)
def test_unknown_labels_are_rejected(question_type, answer):
    with pytest.raises(ValueError):
        answer_to_original(question_type, answer, ORDER)


def test_correct_answer_points_to_same_content_after_shuffle():
    """Đáp án đúng hiển thị trên mã đề phải trỏ đúng nội dung phương án đúng gốc."""
    options = _options("sai 1", "ĐÚNG", "sai 2", "sai 3")
    item = _item(MC, options=options)
    for seed in ("a", "b", "c", "d", "e"):
        order = _option_order_of(item, seed)
        shown = display_options(options, order)
        assert shown[answer_to_display(MC, "B", order)]["content"] == "ĐÚNG"


def test_display_options_without_shuffle_returns_options_unchanged():
    options = _options("x", "y")
    assert display_options(options, {}) is options


# --- dữ liệu vào không hợp lệ ----------------------------------------------


@pytest.mark.parametrize("num_papers", [0, MAX_PAPERS + 1])
def test_num_papers_out_of_range_is_rejected(num_papers):
    with pytest.raises(ValueError):
        ShuffleConfig(num_papers=num_papers)


def test_empty_exam_is_rejected():
    with pytest.raises(ValueError):
        generate_papers([], ShuffleConfig(), seed="r")


def test_duplicate_question_is_rejected():
    item = _item(MC)
    duplicate = ShuffleItem(uuid.uuid4(), item.question_id, MC, options=item.options)
    with pytest.raises(ValueError):
        generate_papers([item, duplicate], ShuffleConfig(), seed="r")
