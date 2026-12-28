"""
Chấm điểm tự động bài làm đã nộp.

Điểm mỗi câu = score_weight của câu x tỉ lệ đúng:
- Trắc nghiệm: chọn đúng phương án -> 1, sai / bỏ trống -> 0.
- Đúng/Sai: theo số ý đúng (ý bỏ trống tính là sai), xem TRUE_FALSE_RATIOS.
  Câu Đúng/Sai có score_weight = 1 thì: 4 ý đúng 1 điểm, 3 ý 0,5, 2 ý 0,25,
  1 ý 0,1, không ý nào 0.
- Trả lời ngắn: khớp đáp án -> 1. Đáp án là số thì so theo giá trị
  ("0,5" = "0.5" = ".50"); không phải số thì so chuỗi, bỏ hoa thường và
  khoảng trắng.

Câu trả lời lưu theo nhãn gốc của câu hỏi nên chấm không phụ thuộc mã đề.
Bài nộp (`submitted`) được chấm ngay trong cùng transaction và chuyển sang
`graded`; finalize_and_grade gom việc nộp hộ bài quá hạn và chấm vào một chỗ.
"""

import unicodedata
from collections import defaultdict
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from uuid import UUID

from sqlalchemy import ColumnElement, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.constant.statuses import ResultVisibility, RoomStatus, SubmissionStatus
from src.app.constant.subject_rules import QuestionType, resolve_question_type
from src.app.crud.crud_submissions import SUBMIT_GRACE, submission_crud
from src.app.model.exam_rooms import ExamRoom
from src.app.model.exams import Exam
from src.app.model.questions import Questions
from src.app.model.student_answers import StudentAnswer
from src.app.model.submissions import Submission

# Số ý đúng -> tỉ lệ điểm của câu Đúng/Sai 4 ý. Đúng hết các ý luôn được trọn
# điểm (kể cả câu không đủ 4 ý).
TRUE_FALSE_RATIOS: Mapping[int, Decimal] = {
    4: Decimal("1"),
    3: Decimal("0.5"),
    2: Decimal("0.25"),
    1: Decimal("0.1"),
    0: Decimal("0"),
}
_FULL = Decimal("1")
_ZERO = Decimal("0")
_TRUE_FALSE_VALUES = {"TRUE": True, "FALSE": False}


@dataclass(frozen=True)
class GradedAnswer:
    is_correct: bool
    score: Decimal
    # Đúng/Sai: số ý đúng / tổng số ý. Loại khác: None.
    correct_parts: int | None = None
    total_parts: int | None = None


# --------------------------------------------------------------------------
# Hàm thuần (test được không cần DB)
# --------------------------------------------------------------------------


def to_decimal(value: float | Decimal | int | None) -> Decimal:
    """score_weight là Float trong model: đi qua str để 0.25 không thành 0.2500000001."""
    if value is None:
        return _ZERO
    return value if isinstance(value, Decimal) else Decimal(str(value))


def parse_true_false(value: str | None) -> dict[str, bool]:
    """'A_TRUE,B_FALSE' -> {'A': True, 'B': False}. Phần sai định dạng bị bỏ qua."""
    parts: dict[str, bool] = {}
    for raw in (value or "").split(","):
        label, _, verdict = raw.strip().upper().partition("_")
        if label and verdict in _TRUE_FALSE_VALUES:
            parts[label] = _TRUE_FALSE_VALUES[verdict]
    return parts


def true_false_ratio(correct: int, total: int) -> Decimal:
    if total > 0 and correct >= total:
        return _FULL
    return TRUE_FALSE_RATIOS.get(correct, _ZERO)


def normalize_short_answer(value: str | None) -> Decimal | str:
    """
    Dạng so sánh của câu trả lời ngắn: số -> Decimal (dấu phẩy thập phân kiểu
    Việt Nam được chấp nhận), còn lại -> chuỗi thường, bỏ khoảng trắng.
    """
    text = unicodedata.normalize("NFKC", value or "")
    compact = "".join(text.split()).casefold()
    if compact.count(",") == 1 and "." not in compact:
        number_text = compact.replace(",", ".")
    else:
        number_text = compact
    try:
        number = Decimal(number_text)
    except InvalidOperation:
        return compact
    return number if number.is_finite() else compact


def grade_answer(
    question_type: str | None,
    correct_answer: str | None,
    selected: str | None,
    weight: float | Decimal | None,
) -> GradedAnswer:
    """Chấm một câu. `selected` và `correct_answer` cùng theo nhãn gốc."""
    points = to_decimal(weight)
    q_type = resolve_question_type(question_type)

    if q_type == QuestionType.TRUE_FALSE:
        expected = parse_true_false(correct_answer)
        given = parse_true_false(selected)
        correct = sum(
            1 for label, value in expected.items() if given.get(label) is value
        )
        total = len(expected)
        ratio = true_false_ratio(correct, total) if total else _ZERO
        return GradedAnswer(
            is_correct=total > 0 and correct == total,
            score=points * ratio,
            correct_parts=correct,
            total_parts=total,
        )

    if not (selected or "").strip() or not (correct_answer or "").strip():
        return GradedAnswer(is_correct=False, score=_ZERO)

    if q_type == QuestionType.MULTIPLE_CHOICE:
        ok = selected.strip().upper() == correct_answer.strip().upper()
    else:
        ok = normalize_short_answer(selected) == normalize_short_answer(correct_answer)
    return GradedAnswer(is_correct=ok, score=points if ok else _ZERO)


def round_score(value: Decimal | float | None) -> float | None:
    """Điểm gửi ra API: số (JSON không có Decimal), làm tròn 2 chữ số."""
    if value is None:
        return None
    return float(to_decimal(value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def result_visible(
    visibility: ResultVisibility, room_state: RoomStatus, finished: bool
) -> bool:
    """Học sinh đã được xem điểm / đáp án của bài này chưa."""
    if not finished or visibility == ResultVisibility.NEVER:
        return False
    if visibility == ResultVisibility.AFTER_END:
        return room_state in (RoomStatus.ENDED, RoomStatus.CLOSED)
    return True


# --------------------------------------------------------------------------
# Chấm trong DB
# --------------------------------------------------------------------------


async def grade_submissions(db: AsyncSession, submission_ids: Iterable[UUID]) -> int:
    """
    Chấm các bài đã nộp: ghi is_correct / score_earned cho từng câu trả lời,
    total_score và trạng thái `graded` cho bài. Không commit.
    Câu bỏ trống không có dòng student_answers nên được 0 điểm.
    """
    ids = list(dict.fromkeys(submission_ids))
    if not ids:
        return 0
    rows = (
        await db.execute(
            select(StudentAnswer, Questions)
            .join(Questions, Questions.id == StudentAnswer.question_id)
            .where(StudentAnswer.submission_id.in_(ids))
        )
    ).all()
    totals: dict[UUID, Decimal] = defaultdict(Decimal)
    for answer, question in rows:
        graded = grade_answer(
            question.question_type,
            question.correct_answer,
            answer.selected_answer,
            question.score_weight,
        )
        answer.is_correct = graded.is_correct
        answer.score_earned = graded.score
        totals[answer.submission_id] += graded.score

    submissions = (
        await db.execute(
            select(Submission)
            .where(Submission.id.in_(ids))
            .execution_options(populate_existing=True)
        )
    ).scalars()
    count = 0
    for submission in submissions:
        if submission.status == SubmissionStatus.DOING.value:
            continue
        submission.total_score = totals.get(submission.id, _ZERO)
        submission.status = SubmissionStatus.GRADED.value
        count += 1
    await db.flush()
    return count


async def grade_pending(
    db: AsyncSession,
    *,
    room_id: UUID | None = None,
    student_id: UUID | None = None,
    submission_id: UUID | None = None,
    teacher_id: UUID | None = None,
) -> int:
    """Chấm các bài đã nộp nhưng chưa chấm trong phạm vi cho trước. Không commit."""
    conditions: list[ColumnElement[bool]] = [
        Submission.status == SubmissionStatus.SUBMITTED.value
    ]
    if room_id is not None:
        conditions.append(Submission.room_id == room_id)
    if student_id is not None:
        conditions.append(Submission.student_id == student_id)
    if submission_id is not None:
        conditions.append(Submission.id == submission_id)
    stmt = select(Submission.id).where(*conditions)
    if teacher_id is not None:
        stmt = (
            stmt.join(ExamRoom, ExamRoom.id == Submission.room_id)
            .join(Exam, Exam.id == ExamRoom.exam_id)
            .where(Exam.created_by == teacher_id)
        )
    # Request khác đang chấm / nộp bài này thì để nó làm, không chờ khoá.
    stmt = stmt.with_for_update(of=Submission, skip_locked=True)
    ids = list((await db.execute(stmt)).scalars())
    return await grade_submissions(db, ids)


async def finalize_and_grade(
    db: AsyncSession,
    now: datetime,
    grace: timedelta = SUBMIT_GRACE,
    **scope: UUID,
) -> bool:
    """
    Nộp hộ bài quá hạn rồi chấm mọi bài đã nộp chưa chấm trong phạm vi.
    Trả về True nếu có thay đổi (bên gọi tự commit). Không commit.
    """
    finalized = await submission_crud.finalize_expired(db, now, grace, **scope)
    graded = await grade_pending(db, **scope)
    return bool(finalized or graded)
