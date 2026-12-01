"""
Chuẩn hoá output của Chain 2 trước khi đưa vào hệ thống.

AI không phải lúc nào cũng tuân thủ prompt, nên các lỗi cấu trúc hay gặp được
sửa lại một cách tất định ở đây:
- Câu Đúng/Sai bị tách mỗi ý a/b/c/d thành một câu con -> gộp lại thành 1 câu 4 ý.
- "Đoạn văn chung" chỉ có 1 câu con (thực chất là phần dẫn của câu) -> gộp vào câu đó.
- Đoạn văn thiếu `question_type`, sai điểm.
- `temp_id` trùng nhau giữa các phần (mỗi phần gọi AI riêng nên đều đánh số từ q1/p1).
"""

import logging
import re
from typing import Any

logger = logging.getLogger("fastapi_logger")

TRUE_FALSE = "Đúng/Sai"
TF_KEYS = ("A", "B", "C", "D")
TF_SCORE = 1.0

_STATEMENT_LABEL_RE = re.compile(r"^\s*[a-dA-D]\s*[\).:]\s*")
_SUB_LABEL_RE = re.compile(r"(Câu\s*\d+)\s*[a-dA-D]\s*$", re.IGNORECASE)


def _has_options(q: dict[str, Any]) -> bool:
    opts = q.get("options")
    return isinstance(opts, dict) and any(opts.values())


def _children_of(questions: list[dict[str, Any]], pid: Any) -> list[dict[str, Any]]:
    return [q for q in questions if not q.get("is_passage") and q.get("temp_parent_id") == pid]


def _merge_split_true_false(
    passage: dict[str, Any], children: list[dict[str, Any]]
) -> dict[str, Any]:
    """Gộp đoạn dẫn + các ý (đang là câu con) thành 1 câu Đúng/Sai 4 ý."""
    options: dict[str, dict[str, Any]] = {}
    answers: dict[str, Any] = {}
    for key, child in zip(TF_KEYS, children, strict=False):
        options[key] = {
            "content": _STATEMENT_LABEL_RE.sub("", str(child.get("content") or "")),
            "image_placeholder": child.get("question_image_placeholder"),
        }
        if child.get("correct_answer") not in (None, ""):
            answers[key] = child["correct_answer"]

    source_label = str(passage.get("source_label") or children[0].get("source_label") or "")
    return {
        **passage,
        "is_passage": False,
        "temp_parent_id": None,
        "question_type": TRUE_FALSE,
        "source_label": _SUB_LABEL_RE.sub(r"\1", source_label).strip(),
        "options": options,
        "correct_answer": answers or None,
        "score": TF_SCORE,
        "level": passage.get("level") or children[0].get("level"),
        "topic": passage.get("topic") or children[0].get("topic"),
    }


def _merge_single_child(passage: dict[str, Any], child: dict[str, Any]) -> dict[str, Any]:
    """Đoạn văn chỉ dùng cho 1 câu -> là phần dẫn của câu đó."""
    merged = dict(child)
    p_content = str(passage.get("content") or "").strip()
    c_content = str(child.get("content") or "").strip()
    merged["content"] = f"{p_content}\n{c_content}".strip()
    merged["temp_parent_id"] = passage.get("temp_parent_id")

    p_img = passage.get("question_image_placeholder")
    c_img = child.get("question_image_placeholder")
    if p_img and not c_img:
        merged["question_image_placeholder"] = p_img
    elif p_img and c_img and p_img != c_img:
        # Model chỉ lưu 1 ảnh/câu: giữ ảnh của phần dẫn, ảnh còn lại để trong
        # content để extraction_service ghi log cảnh báo.
        merged["question_image_placeholder"] = p_img
        merged["content"] = f"{merged['content']}\n{c_img}"
    return merged


def _fix_passages(questions: list[dict[str, Any]], section_type: str) -> list[dict[str, Any]]:
    result: list[dict[str, Any]] = []
    consumed: set[int] = set()

    for q in questions:
        if id(q) in consumed:
            continue
        if not q.get("is_passage"):
            result.append(q)
            continue

        pid = q.get("temp_id")
        children = _children_of(questions, pid) if pid else []

        is_split_tf = (
            section_type == TRUE_FALSE
            and 2 <= len(children) <= 4
            and all(not _has_options(c) for c in children)
        )
        if is_split_tf:
            logger.info("Gộp câu Đúng/Sai bị tách ý: %s (%d ý)", q.get("source_label"), len(children))
            result.append(_merge_split_true_false(q, children))
            consumed.update(id(c) for c in children)
            continue

        if len(children) == 1:
            logger.info("Gộp đoạn văn chỉ có 1 câu con vào câu: %s", q.get("source_label"))
            result.append(_merge_single_child(q, children[0]))
            consumed.add(id(children[0]))
            continue

        if not children:
            logger.warning("Đoạn văn chung không có câu con nào: %s", q.get("source_label"))
        result.append(q)

    return result


def _apply_defaults(q: dict[str, Any], section_type: str) -> None:
    if not q.get("question_type"):
        q["question_type"] = section_type
    if q.get("is_passage"):
        q["score"] = 0
        q["options"] = None
        q["correct_answer"] = None
    elif q.get("question_type") == TRUE_FALSE:
        q["score"] = TF_SCORE


def _namespace_ids(questions: list[dict[str, Any]], section_idx: int) -> None:
    """Thêm tiền tố theo phần để temp_id không trùng giữa các phần."""
    prefix = f"s{section_idx}_"
    id_map: dict[str, str] = {}
    for i, q in enumerate(questions):
        old = q.get("temp_id")
        new = f"{prefix}{old}" if old else f"{prefix}auto{i}"
        if old and old not in id_map:
            id_map[str(old)] = new
        elif old:
            new = f"{prefix}{old}_{i}"  # AI tự sinh trùng temp_id trong cùng phần
        q["temp_id"] = new

    passage_ids = {q["temp_id"] for q in questions if q.get("is_passage")}
    for q in questions:
        parent = q.get("temp_parent_id")
        if not parent:
            q["temp_parent_id"] = None
            continue
        new_parent = id_map.get(str(parent))
        if new_parent not in passage_ids:
            logger.warning(
                "Câu %s trỏ tới đoạn văn không tồn tại (%s), chuyển thành câu độc lập",
                q.get("source_label"), parent,
            )
            new_parent = None
        q["temp_parent_id"] = new_parent


def normalize_section_questions(
    raw: Any, section: dict[str, Any], section_idx: int
) -> list[dict[str, Any]]:
    if not isinstance(raw, list):
        logger.warning("Chain 2 trả về không phải list cho phần %s", section.get("section_name"))
        return []

    section_type = str(section.get("question_type") or "Trắc nghiệm")
    questions = [dict(q) for q in raw if isinstance(q, dict)]

    questions = _fix_passages(questions, section_type)
    for q in questions:
        _apply_defaults(q, section_type)
    _namespace_ids(questions, section_idx)
    return questions
