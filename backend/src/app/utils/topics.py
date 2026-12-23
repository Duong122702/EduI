"""
Một câu hỏi có thể thuộc nhiều chủ đề. Cột `questions.topic` lưu chúng thành
một chuỗi, các chủ đề nối bằng " - " (vd: "Tích phân - Đạo hàm") để hiển thị
thẳng ra giao diện. Tên một chủ đề vì thế không được chứa dấu "-".
"""

TOPIC_SEPARATOR = " - "


def split_topics(raw: str | None) -> list[str]:
    """Tách chuỗi chủ đề thành danh sách: bỏ khoảng trắng thừa, mục rỗng, mục trùng."""
    if not raw:
        return []
    seen: set[str] = set()
    topics: list[str] = []
    for part in raw.split("-"):
        topic = " ".join(part.split())
        key = topic.casefold()
        if topic and key not in seen:
            seen.add(key)
            topics.append(topic)
    return topics


def normalize_topic(raw: str | None) -> str | None:
    """Chuẩn hoá chuỗi chủ đề trước khi lưu; không có chủ đề nào thì trả về None."""
    topics = split_topics(raw)
    return TOPIC_SEPARATOR.join(topics) if topics else None
