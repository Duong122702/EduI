"""
Mã nhận diện nội dung câu hỏi, dùng để chặn lưu trùng câu hỏi vào ngân hàng.

Hai câu được coi là trùng khi cùng môn, cùng loại (đoạn văn chung / câu hỏi),
cùng nội dung và cùng nội dung các phương án sau khi chuẩn hoá. Không tính
nhãn "Câu x", đáp án, lời giải, điểm, mức độ, chủ đề: cùng một câu nhưng AI
tách ra đáp án/điểm khác thì vẫn là trùng.

Câu có ảnh (ảnh câu hỏi hoặc ảnh phương án) KHÔNG được nhận diện: hai câu
cùng chữ "Hình nào sau đây..." nhưng khác ảnh là hai câu khác nhau, mà URL ảnh
mỗi lần upload lại khác nhau nên không so được. Trả về None = không chống trùng.

Phạm vi trùng còn tính theo parent_id (xem unique index trong model): cùng
một câu hỏi con nằm dưới hai đoạn văn khác nhau không bị coi là trùng.
"""

import hashlib
import json
import re
import unicodedata
from typing import Any

from src.app.constant.subject_rules import resolve_subject

_PLACEHOLDER_RE = re.compile(r"\[IMAGE_\d+\]")
_LEADING_LABEL_RE = re.compile(r"^\s*câu\s*\d+\s*[a-d]?\s*[.:)]\s*", re.IGNORECASE)
_WS_RE = re.compile(r"\s+")
OPTION_KEYS = ("A", "B", "C", "D")


def normalize_text(value: object) -> str:
    text = unicodedata.normalize("NFC", str(value or ""))
    text = _PLACEHOLDER_RE.sub(" ", text)
    text = _LEADING_LABEL_RE.sub("", text)
    return _WS_RE.sub(" ", text).strip().lower()


def _normalize_subject(subject: object) -> str:
    resolved = resolve_subject(str(subject or ""))
    return resolved.value if resolved else normalize_text(subject)


def _option_parts(options: Any) -> tuple[list[str], bool]:
    """(nội dung A-D đã chuẩn hoá, có ảnh phương án hay không)."""
    if not isinstance(options, dict):
        return [], False
    contents: list[str] = []
    has_image = False
    for key in OPTION_KEYS:
        opt = options.get(key) or options.get(key.lower())
        if isinstance(opt, dict):
            contents.append(normalize_text(opt.get("content")))
            has_image = has_image or bool(opt.get("image_url") or opt.get("imageUrl"))
        else:
            contents.append(normalize_text(opt))
    return contents, has_image


def question_fingerprint(
    *,
    subject: object,
    content: object,
    is_passage: bool,
    options: Any = None,
    has_image: bool = False,
) -> str | None:
    """sha256 của nội dung đã chuẩn hoá, hoặc None nếu câu không chống trùng được."""
    if has_image:
        return None
    option_contents, option_has_image = (
        ([], False) if is_passage else _option_parts(options)
    )
    if option_has_image:
        return None
    norm_content = normalize_text(content)
    if not norm_content and not any(option_contents):
        return None

    payload = [
        _normalize_subject(subject),
        bool(is_passage),
        norm_content,
        option_contents,
    ]
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def fingerprint_of_question(q: Any) -> str | None:
    """Tính mã cho object Questions (ORM) hoặc dict có cùng tên field."""
    get = q.get if isinstance(q, dict) else lambda k: getattr(q, k, None)
    is_passage = bool(get("is_passage"))
    return question_fingerprint(
        subject=get("subject"),
        content=get("content"),
        is_passage=is_passage,
        options=None if is_passage else get("options"),
        has_image=bool(get("image_url")),
    )
