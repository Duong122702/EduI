import unicodedata

# Thang 4 mức độ nhận thức, từ dễ đến khó (khớp frontend/src/constants/levelScale.ts).
QUESTION_LEVELS: tuple[str, ...] = (
    "Nhận biết",
    "Thông hiểu",
    "Vận dụng",
    "Vận dụng cao",
)

_LEVEL_KEYS = {
    " ".join(unicodedata.normalize("NFC", lvl).casefold().split()): lvl
    for lvl in QUESTION_LEVELS
}


def resolve_level(value: str | None) -> str | None:
    """Đưa mức độ lưu trong DB (khác hoa thường / khoảng trắng) về tên chuẩn."""
    if not value:
        return None
    return _LEVEL_KEYS.get(
        " ".join(unicodedata.normalize("NFC", value).casefold().split())
    )
