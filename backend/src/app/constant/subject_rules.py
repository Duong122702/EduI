import enum
import unicodedata


class QuestionType(enum.StrEnum):
    MULTIPLE_CHOICE = "Trắc nghiệm"
    TRUE_FALSE = "Đúng/Sai"
    SHORT_ANSWER = "Trả lời ngắn"


class Subject(enum.StrEnum):
    MATH = "Toán học"
    PHYSICAL = "Vật lý"
    HISTORY = "Lịch sử"
    GEOGRAPHY = "Địa lý"
    CHEMISTRY = "Hóa học"
    BIOLOGY = "Sinh học"
    ENGLISH = "Tiếng anh"


SUBJECT_RULES = {
    Subject.MATH: {
        QuestionType.MULTIPLE_CHOICE: 12,
        QuestionType.TRUE_FALSE: 4,
        QuestionType.SHORT_ANSWER: 6,
    },
    Subject.PHYSICAL: {
        QuestionType.MULTIPLE_CHOICE: 18,
        QuestionType.TRUE_FALSE: 4,
        QuestionType.SHORT_ANSWER: 6,
    },
    Subject.HISTORY: {
        QuestionType.MULTIPLE_CHOICE: 24,
        QuestionType.TRUE_FALSE: 4,
    },
    Subject.GEOGRAPHY: {
        QuestionType.MULTIPLE_CHOICE: 18,
        QuestionType.TRUE_FALSE: 4,
        QuestionType.SHORT_ANSWER: 6,
    },
    Subject.CHEMISTRY: {
        QuestionType.MULTIPLE_CHOICE: 18,
        QuestionType.TRUE_FALSE: 4,
        QuestionType.SHORT_ANSWER: 6,
    },
    Subject.BIOLOGY: {
        QuestionType.MULTIPLE_CHOICE: 18,
        QuestionType.TRUE_FALSE: 4,
        QuestionType.SHORT_ANSWER: 6,
    },
    Subject.ENGLISH: {
        QuestionType.MULTIPLE_CHOICE: 40,
    },
}


def _key(value: str) -> str:
    # NFC + chữ thường + gộp khoảng trắng; "hoá" (bỏ dấu kiểu cũ) -> "hóa".
    text = unicodedata.normalize("NFC", value).casefold()
    text = " ".join(text.split())
    return text.replace("hoá", "hóa").replace("lí", "lý").replace("thuỷ", "thủy")


_QUESTION_TYPE_ALIASES: dict[str, QuestionType] = {
    # slug frontend dùng khi lọc câu hỏi
    "multiple-choice": QuestionType.MULTIPLE_CHOICE,
    "true-false": QuestionType.TRUE_FALSE,
    "short-answer": QuestionType.SHORT_ANSWER,
    # các tên cũ / tên AI hay trả về
    "trắc nghiệm": QuestionType.MULTIPLE_CHOICE,
    "đúng/sai": QuestionType.TRUE_FALSE,
    "đúng sai": QuestionType.TRUE_FALSE,
    "trả lời ngắn": QuestionType.SHORT_ANSWER,
    "câu hỏi ngắn": QuestionType.SHORT_ANSWER,
    "tự luận": QuestionType.SHORT_ANSWER,
}

_SUBJECT_ALIASES: dict[str, Subject] = {
    **{_key(s.value): s for s in Subject},
    **{_key(s.name): s for s in Subject},
    "toán": Subject.MATH,
    "lý": Subject.PHYSICAL,
    "vật lý": Subject.PHYSICAL,
    "sử": Subject.HISTORY,
    "địa": Subject.GEOGRAPHY,
    "hóa": Subject.CHEMISTRY,
    "sinh": Subject.BIOLOGY,
    "anh": Subject.ENGLISH,
    "tiếng anh": Subject.ENGLISH,
    "english": Subject.ENGLISH,
}


def resolve_question_type(value: str | None) -> QuestionType | None:
    if not value:
        return None
    return _QUESTION_TYPE_ALIASES.get(_key(value))


def resolve_subject(value: str | None) -> Subject | None:
    if not value:
        return None
    return _SUBJECT_ALIASES.get(_key(value))
