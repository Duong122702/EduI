"""
Sinh các mã đề (bản trộn) cho một phòng thi.

Toàn bộ là hàm thuần, không đụng DB: service phòng thi đọc câu hỏi của đề
(theo order_index), gọi `generate_papers()` rồi ghi kết quả vào
exam_papers / paper_questions.

Quy tắc trộn:
1. Đơn vị trộn là "khối": một câu độc lập, hoặc một đoạn văn chung kèm các câu
   con của nó có trong đề. Đoạn văn luôn đứng ngay trước câu con, câu con giữ
   thứ tự gốc (câu đọc hiểu thường đi theo thứ tự các đoạn của bài đọc).
2. Chỉ đảo các khối trong cùng một "phần": dãy khối liền nhau cùng loại câu
   (Trắc nghiệm / Đúng-Sai / Trả lời ngắn). Không khối nào bị đưa sang phần khác.
3. Trộn đáp án: Trắc nghiệm đảo các phương án, Đúng/Sai đảo các mệnh đề.
   Trả lời ngắn và đoạn văn không trộn. Câu có phương án nhắc tới phương án khác
   ("Cả A và B đều đúng", "Tất cả các đáp án trên") giữ nguyên thứ tự.
4. `option_order` là nhãn hiển thị -> nhãn gốc, vd {"A": "C", "B": "A", ...}.
   {} nghĩa là không trộn (nhãn hiển thị = nhãn gốc).
5. Cùng seed thì cùng kết quả; các mã đề trong phòng khác nhau khi còn cách trộn.
"""

from __future__ import annotations

import random
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import TYPE_CHECKING
from uuid import UUID

from src.app.constant.subject_rules import QuestionType, resolve_question_type

if TYPE_CHECKING:
    from src.app.model.question_exams import QuestionExam
    from src.app.model.questions import Questions

MAX_PAPERS = 24
# Mã đề 3 chữ số, lấy ngẫu nhiên để học sinh khó đoán mã đề của bạn bên cạnh.
_PAPER_CODES = range(100, 1000)
# Số lần thử lại khi mã đề vừa trộn trùng hệt một mã đề trước đó.
_DISTINCT_ATTEMPTS = 20
_OPTION_SHUFFLE_TYPES = frozenset({QuestionType.MULTIPLE_CHOICE, QuestionType.TRUE_FALSE})

# Phương án nhắc tới phương án khác: trộn sẽ làm sai nghĩa.
_LABEL_REFERENCE = re.compile(r"\b[A-H]\s*(?:,|và|hoặc|and|or|&)\s*[A-H]\b")
_PHRASE_REFERENCE = re.compile(
    r"tất cả|cả (?:hai|ba|bốn)|đều (?:đúng|sai)"
    r"|(?:các|những) (?:đáp án|phương án|ý|câu) (?:trên|đã nêu)"
    r"|\ball of the above\b|\bnone of the above\b|\bboth\b",
    re.IGNORECASE,
)
_TF_PART = re.compile(r"^([A-Za-z])_(TRUE|FALSE)$", re.IGNORECASE)


@dataclass(frozen=True)
class ShuffleItem:
    """Một câu của đề, theo đúng thứ tự order_index."""

    exam_question_id: UUID
    question_id: UUID
    question_type: str | None
    is_passage: bool = False
    parent_id: UUID | None = None
    # options JSONB của câu: dict {"A": {...}, ...}; có thể là None hoặc scalar.
    options: object = None

    @classmethod
    def from_row(cls, link: QuestionExam, question: Questions) -> ShuffleItem:
        return cls(
            exam_question_id=link.id,
            question_id=question.id,
            question_type=question.question_type,
            is_passage=bool(question.is_passage),
            parent_id=question.parent_id,
            options=question.options,
        )


@dataclass(frozen=True)
class ShuffleConfig:
    num_papers: int = 1
    shuffle_questions: bool = True
    shuffle_options: bool = True

    def __post_init__(self) -> None:
        if not 1 <= self.num_papers <= MAX_PAPERS:
            raise ValueError(f"Số mã đề phải từ 1 đến {MAX_PAPERS}")


@dataclass(frozen=True)
class PaperSlot:
    exam_question_id: UUID
    question_order: int  # từ 1
    option_order: dict[str, str]  # nhãn hiển thị -> nhãn gốc; {} = không trộn


@dataclass(frozen=True)
class GeneratedPaper:
    paper_code: str
    slots: tuple[PaperSlot, ...]


@dataclass(frozen=True)
class _Block:
    section: str
    items: tuple[ShuffleItem, ...]


def generate_papers(
    items: Sequence[ShuffleItem], config: ShuffleConfig, seed: str
) -> list[GeneratedPaper]:
    """
    Sinh `config.num_papers` mã đề từ các câu của đề (`items` theo order_index).
    `seed` nên gắn với phòng (vd room_id) để sinh lại vẫn ra đúng các mã đề cũ.
    """
    if not items:
        raise ValueError("Đề không có câu hỏi nào để tạo mã đề")
    question_ids = [item.question_id for item in items]
    if len(set(question_ids)) != len(question_ids):
        raise ValueError("Một câu hỏi xuất hiện nhiều lần trong đề")

    sections = _group_sections(_build_blocks(items))
    codes = sorted(random.Random(f"{seed}:codes").sample(_PAPER_CODES, config.num_papers))

    papers: list[GeneratedPaper] = []
    seen: set[tuple] = set()
    for index, code in enumerate(codes):
        for attempt in range(_DISTINCT_ATTEMPTS):
            slots = _build_slots(sections, config, random.Random(f"{seed}:{index}:{attempt}"))
            signature = _signature(slots)
            if signature not in seen:
                break
        # Hết lượt thử (đề quá ít cách trộn) thì chấp nhận mã đề trùng nội dung.
        seen.add(signature)
        papers.append(GeneratedPaper(paper_code=str(code), slots=tuple(slots)))
    return papers


def display_options(options: object, option_order: Mapping[str, str]) -> object:
    """Phương án theo thứ tự hiển thị của mã đề (để gửi cho học sinh)."""
    if not option_order or not isinstance(options, Mapping):
        return options
    return {display: options[original] for display, original in option_order.items()}


def answer_to_original(
    question_type: str | None, answer: str | None, option_order: Mapping[str, str]
) -> str | None:
    """
    Đổi câu trả lời học sinh chọn (nhãn hiển thị) về nhãn gốc để lưu và chấm.
    Trắc nghiệm: "B" -> "D". Đúng/Sai: "A_TRUE,B_FALSE" -> theo nhãn gốc, xếp A..D.
    Nhãn không có trong mã đề -> ValueError.
    """
    return _remap(question_type, answer, option_order)


def answer_to_display(
    question_type: str | None, answer: str | None, option_order: Mapping[str, str]
) -> str | None:
    """Ngược với answer_to_original: đáp án gốc -> nhãn trên mã đề (khi công bố đáp án)."""
    return _remap(question_type, answer, {v: k for k, v in option_order.items()})


# --------------------------------------------------------------------------
# Nội bộ
# --------------------------------------------------------------------------


def _section_of(item: ShuffleItem) -> str:
    resolved = resolve_question_type(item.question_type)
    if resolved is not None:
        return resolved.value
    return " ".join((item.question_type or "").casefold().split())


def _build_blocks(items: Sequence[ShuffleItem]) -> list[_Block]:
    passage_ids = {item.question_id for item in items if item.is_passage}
    children: dict[UUID, list[ShuffleItem]] = {}
    for item in items:
        if not item.is_passage and item.parent_id in passage_ids:
            children.setdefault(item.parent_id, []).append(item)

    blocks: list[_Block] = []
    for item in items:
        if item.is_passage:
            members = (item, *children.get(item.question_id, ()))
            blocks.append(_Block(_section_of(item), members))
        elif item.parent_id not in passage_ids:
            blocks.append(_Block(_section_of(item), (item,)))
        # Câu con của một đoạn văn có trong đề: đã đi cùng khối của đoạn văn.
    return blocks


def _group_sections(blocks: list[_Block]) -> list[list[_Block]]:
    sections: list[list[_Block]] = []
    for block in blocks:
        if sections and sections[-1][0].section == block.section:
            sections[-1].append(block)
        else:
            sections.append([block])
    return sections


def _build_slots(
    sections: list[list[_Block]], config: ShuffleConfig, rng: random.Random
) -> list[PaperSlot]:
    ordered: list[ShuffleItem] = []
    for section in sections:
        blocks = list(section)
        if config.shuffle_questions:
            rng.shuffle(blocks)
        for block in blocks:
            ordered.extend(block.items)
    return [
        PaperSlot(
            exam_question_id=item.exam_question_id,
            question_order=position,
            option_order=_option_order(item, config, rng),
        )
        for position, item in enumerate(ordered, start=1)
    ]


def _option_order(item: ShuffleItem, config: ShuffleConfig, rng: random.Random) -> dict[str, str]:
    labels = _shufflable_labels(item) if config.shuffle_options else None
    if not labels:
        return {}
    shuffled = labels.copy()
    rng.shuffle(shuffled)
    return dict(zip(labels, shuffled, strict=True))


def _shufflable_labels(item: ShuffleItem) -> list[str] | None:
    if item.is_passage or resolve_question_type(item.question_type) not in _OPTION_SHUFFLE_TYPES:
        return None
    options = item.options
    if not isinstance(options, Mapping) or len(options) < 2:
        return None
    if any(_mentions_other_options(_option_text(value)) for value in options.values()):
        return None
    return sorted(options)


def _option_text(value: object) -> str:
    if isinstance(value, Mapping):
        return str(value.get("content") or "")
    return "" if value is None else str(value)


def _mentions_other_options(text: str) -> bool:
    return bool(_LABEL_REFERENCE.search(text) or _PHRASE_REFERENCE.search(text))


def _signature(slots: list[PaperSlot]) -> tuple:
    return tuple(
        (slot.exam_question_id, tuple(sorted(slot.option_order.items()))) for slot in slots
    )


def _remap(
    question_type: str | None, answer: str | None, mapping: Mapping[str, str]
) -> str | None:
    if answer is None or not mapping:
        return answer
    q_type = resolve_question_type(question_type)

    if q_type == QuestionType.MULTIPLE_CHOICE:
        label = answer.strip().upper()
        if label not in mapping:
            raise ValueError(f"Phương án '{answer}' không có trong câu hỏi")
        return mapping[label]

    if q_type == QuestionType.TRUE_FALSE:
        parts: dict[str, str] = {}
        for raw in filter(None, (p.strip() for p in answer.split(","))):
            match = _TF_PART.match(raw)
            if match is None or match.group(1).upper() not in mapping:
                raise ValueError(f"Câu trả lời Đúng/Sai '{raw}' không hợp lệ")
            parts[mapping[match.group(1).upper()]] = match.group(2).upper()
        return ",".join(f"{label}_{value}" for label, value in sorted(parts.items()))

    return answer
