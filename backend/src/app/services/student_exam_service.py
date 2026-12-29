"""
Nghiệp vụ phòng thi phía học sinh: tra cứu phòng bằng mã, vào phòng (nhận mã
đề, tạo bài làm), tải đề, lưu câu trả lời và nộp bài.

- Hạn nộp do server tính: min(giờ vào + thời lượng đề, giờ kết thúc phòng).
  Giáo viên kéo dài giờ kết thúc thì hạn nộp của bài đang làm cũng dài theo.
- Không có tiến trình chạy nền: bài quá hạn được nộp hộ ngay khi có thao tác
  chạm tới nó (xem SubmissionCRUD.finalize_expired), giờ nộp ghi bằng hạn nộp.
- Câu trả lời đi lên theo nhãn HIỂN THỊ của mã đề, lưu theo nhãn GỐC
  (paper_questions.option_order), trả về lại theo nhãn hiển thị.
- Bài nộp được chấm ngay (grading_service) và chuyển sang `graded`. Điểm và
  đáp án chỉ trả cho học sinh khi cấu hình phòng cho phép (show_score /
  show_answers).
- Rời khỏi trang làm bài được ghi vào cheat_logs (xem anti_cheat); vượt quá số
  lần cho phép thì bài bị nộp ngay.
"""

import logging
import random
import secrets
from collections.abc import Iterable, Mapping, Sequence
from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import status
from redis.exceptions import RedisError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.constant.codes import ExamRoomCodes, StudentExamCodes
from src.app.constant.statuses import RoomStatus, SubmissionStatus
from src.app.constant.subject_rules import QuestionType, resolve_question_type
from src.app.core.exceptions import CustomAPIException
from src.app.core.redis import redis_client
from src.app.crud.crud_submissions import SUBMIT_GRACE, SubmissionRow, submission_crud
from src.app.model.exam_rooms import ExamRoom
from src.app.model.paper_questions import PaperQuestion
from src.app.model.questions import Questions
from src.app.model.student_answers import StudentAnswer
from src.app.model.submissions import Submission
from src.app.schemas.exam_room.room_settings import AntiCheatSettings, RoomSettings
from src.app.schemas.student_exam.student_exam_response import (
    ExamOption,
    ExamQuestion,
    JoinRoomResponse,
    ReviewQuestion,
    RoomLookupResponse,
    SaveAnswersResponse,
    StudentAntiCheat,
    SubmissionResponse,
    SubmissionResult,
    ViolationResponse,
)
from src.app.schemas.student_exam.student_exam_schema import (
    SHORT_ANSWER_MAX_LENGTH,
    AnswerItem,
)
from src.app.services.anti_cheat import (
    MAX_LOGGED_VIOLATIONS,
    CheatEvent,
    auto_submitted,
    count_violations,
    exceeds_limit,
    log_entry,
)
from src.app.services.exam_room_service import room_status
from src.app.services.grading_service import (
    finalize_and_grade,
    grade_answer,
    grade_submissions,
    result_visible,
    round_score,
)
from src.app.services.paper_shuffle_service import (
    answer_to_display,
    answer_to_original,
    display_options,
)

logger = logging.getLogger("fastapi_logger")

# Sai mật khẩu quá số lần này trong cửa sổ thời gian thì tạm khoá vào phòng.
PASSWORD_MAX_FAILURES = 10
PASSWORD_FAILURE_WINDOW = timedelta(minutes=10)
_DONE_STATUSES = (SubmissionStatus.SUBMITTED.value, SubmissionStatus.GRADED.value)
_DEFAULT_LABELS = ("A", "B", "C", "D")
_TRUE_FALSE_VALUES = ("TRUE", "FALSE")


# --------------------------------------------------------------------------
# Hàm thuần (test được không cần DB)
# --------------------------------------------------------------------------


def normalize_room_code(value: str) -> str:
    """Học sinh gõ thường / có khoảng trắng / gạch nối vẫn nhận."""
    return "".join(ch for ch in value.upper() if ch.isalnum())


def submission_deadline(
    started_at: datetime, duration_minutes: int, room: ExamRoom
) -> datetime:
    """Khớp crud_submissions.deadline_expression."""
    return min(started_at + timedelta(minutes=duration_minutes), room.end_time)


def join_deadline(room: ExamRoom, settings: RoomSettings) -> datetime:
    if settings.late_join_minutes is None:
        return room.end_time
    return min(
        room.start_time + timedelta(minutes=settings.late_join_minutes), room.end_time
    )


def ensure_room_joinable(room: ExamRoom, settings: RoomSettings, now: datetime) -> None:
    current = room_status(room, now)
    if current == RoomStatus.SCHEDULED:
        raise CustomAPIException(
            status_code=status.HTTP_409_CONFLICT,
            code=StudentExamCodes.ROOM_NOT_STARTED,
            message="Phòng thi chưa tới giờ bắt đầu",
            details={"startTime": room.start_time.isoformat()},
        )
    if current == RoomStatus.CLOSED:
        raise CustomAPIException(
            status_code=status.HTTP_409_CONFLICT,
            code=StudentExamCodes.ROOM_CLOSED,
            message="Giáo viên đã đóng phòng thi này",
        )
    if current == RoomStatus.ENDED:
        raise CustomAPIException(
            status_code=status.HTTP_409_CONFLICT,
            code=StudentExamCodes.ROOM_ENDED,
            message="Phòng thi đã hết giờ",
        )
    deadline = join_deadline(room, settings)
    if now > deadline:
        raise CustomAPIException(
            status_code=status.HTTP_409_CONFLICT,
            code=StudentExamCodes.JOIN_TOO_LATE,
            message="Đã quá thời gian cho phép vào phòng thi",
            details={"joinDeadline": deadline.isoformat()},
        )


def password_matches(expected: str | None, given: str | None) -> bool:
    if expected is None:
        return True
    return secrets.compare_digest(expected.encode(), (given or "").encode())


def pick_paper(loads: Sequence[tuple[UUID, int]], rng: random.Random) -> UUID:
    """Mã đề đang có ít lượt làm nhất; bằng nhau thì chọn ngẫu nhiên."""
    fewest = min(count for _, count in loads)
    return rng.choice([paper_id for paper_id, count in loads if count == fewest])


def display_labels(question: Questions, option_order: Mapping[str, str]) -> list[str]:
    """Nhãn phương án / ý mà học sinh thấy trên mã đề."""
    if option_order:
        return sorted(option_order)
    if isinstance(question.options, Mapping) and question.options:
        return sorted(str(key).upper() for key in question.options)
    return list(_DEFAULT_LABELS)


def normalize_answer(
    question_type: str | None, answer: str | None, labels: Sequence[str]
) -> str | None:
    """
    Kiểm tra và chuẩn hoá câu trả lời (vẫn theo nhãn hiển thị).
    Rỗng -> None (bỏ câu trả lời). Sai định dạng -> ValueError.
    """
    text = (answer or "").strip()
    if not text:
        return None
    q_type = resolve_question_type(question_type)

    if q_type == QuestionType.MULTIPLE_CHOICE:
        label = text.upper()
        if label not in labels:
            raise ValueError(f"Phương án '{text}' không có trong câu hỏi")
        return label

    if q_type == QuestionType.TRUE_FALSE:
        parts: dict[str, str] = {}
        for raw in filter(None, (p.strip() for p in text.split(","))):
            label, _, value = raw.upper().partition("_")
            if label not in labels or value not in _TRUE_FALSE_VALUES:
                raise ValueError(f"Câu trả lời Đúng/Sai '{raw}' không hợp lệ")
            parts[label] = value
        if not parts:
            return None
        return ",".join(f"{label}_{value}" for label, value in sorted(parts.items()))

    if len(text) > SHORT_ANSWER_MAX_LENGTH:
        raise ValueError(f"Câu trả lời ngắn dài tối đa {SHORT_ANSWER_MAX_LENGTH} ký tự")
    return text


def build_exam_questions(
    slots: Iterable[tuple[PaperQuestion, Questions]],
) -> list[ExamQuestion]:
    """Đề theo thứ tự mã đề, phương án đã trộn, không có đáp án / lời giải."""
    result: list[ExamQuestion] = []
    number = 0
    for slot, question in slots:
        if not question.is_passage:
            number += 1
        result.append(
            ExamQuestion(
                id=question.id,
                number=None if question.is_passage else number,
                is_passage=question.is_passage,
                parent_id=question.parent_id,
                question_type=question.question_type,
                content=question.content,
                image_url=question.image_url,
                options=_exam_options(question, slot.option_order),
            )
        )
    return result


def _exam_options(
    question: Questions, option_order: Mapping[str, str]
) -> dict[str, ExamOption] | None:
    if question.is_passage or not isinstance(question.options, Mapping):
        return None
    if resolve_question_type(question.question_type) == QuestionType.SHORT_ANSWER:
        return None
    ordered = display_options(question.options, option_order)
    if not isinstance(ordered, Mapping) or not ordered:
        return None
    options: dict[str, ExamOption] = {}
    for label in sorted(ordered):
        value = ordered[label]
        if isinstance(value, Mapping):
            options[str(label).upper()] = ExamOption(
                content=str(value.get("content") or ""),
                image_url=value.get("image_url") or value.get("imageUrl"),
            )
        else:
            options[str(label).upper()] = ExamOption(
                content="" if value is None else str(value)
            )
    return options


def build_review(
    slots: Iterable[tuple[PaperQuestion, Questions]],
    stored: Mapping[UUID, StudentAnswer],
    *,
    with_scores: bool,
) -> list[ReviewQuestion]:
    """
    Xem lại bài: đề theo mã đề kèm câu trả lời, đáp án đúng (theo nhãn hiển
    thị), lời giải và kết quả từng câu. Điểm từng câu chỉ có khi with_scores.
    """
    slots = list(slots)
    by_id = {question.id: (slot, question) for slot, question in slots}
    review: list[ReviewQuestion] = []
    for item in build_exam_questions(slots):
        slot, question = by_id[item.id]
        if question.is_passage:
            review.append(ReviewQuestion(**item.model_dump()))
            continue
        answer = stored.get(question.id)
        selected = answer.selected_answer if answer else None
        graded = grade_answer(
            question.question_type,
            question.correct_answer,
            selected,
            question.score_weight,
        )
        review.append(
            ReviewQuestion(
                **item.model_dump(),
                answer=_display_or_none(question, selected, slot.option_order),
                correct_answer=_display_or_none(
                    question, question.correct_answer, slot.option_order
                ),
                explanation=question.explanation,
                is_correct=graded.is_correct,
                correct_parts=graded.correct_parts,
                total_parts=graded.total_parts,
                score=round_score(graded.score) if with_scores else None,
                max_score=round_score(question.score_weight) if with_scores else None,
            )
        )
    return review


def student_anti_cheat(settings: AntiCheatSettings) -> StudentAntiCheat | None:
    if not settings.detect_tab_switch:
        return None
    return StudentAntiCheat(
        max_violations=settings.max_violations,
        auto_submit_on_exceed=settings.auto_submit_on_exceed,
    )


def _display_or_none(
    question: Questions, value: str | None, option_order: Mapping[str, str]
) -> str | None:
    if not value:
        return None
    try:
        return answer_to_display(question.question_type, value, option_order)
    except ValueError:
        logger.warning("Đáp án không khớp mã đề: question=%s", question.id)
        return None


# --------------------------------------------------------------------------
# Lỗi
# --------------------------------------------------------------------------


def _room_not_found() -> CustomAPIException:
    return CustomAPIException(
        status_code=status.HTTP_404_NOT_FOUND,
        code=ExamRoomCodes.ROOM_NOT_FOUND,
        message="Không tìm thấy phòng thi với mã này",
    )


def _submission_not_found() -> CustomAPIException:
    return CustomAPIException(
        status_code=status.HTTP_404_NOT_FOUND,
        code=StudentExamCodes.SUBMISSION_NOT_FOUND,
        message="Không tìm thấy bài làm",
    )


def _submission_finished(time_up: bool) -> CustomAPIException:
    return CustomAPIException(
        status_code=status.HTTP_409_CONFLICT,
        code=StudentExamCodes.SUBMISSION_FINISHED,
        message="Đã hết giờ làm bài, bài làm đã được nộp"
        if time_up
        else "Bài làm đã được nộp",
    )


# --------------------------------------------------------------------------
# Service
# --------------------------------------------------------------------------


class StudentExamService:
    def __init__(self, rng: random.Random | None = None) -> None:
        self._rng = rng or random.SystemRandom()

    async def lookup_room(
        self,
        db: AsyncSession,
        student_id: UUID,
        room_code: str,
        now: datetime | None = None,
    ) -> RoomLookupResponse:
        """S1. Thông tin phòng trước khi vào (không có mật khẩu, không có đề)."""
        now = now or datetime.now(UTC)
        found = await submission_crud.get_room_by_code(
            db, normalize_room_code(room_code)
        )
        if found is None:
            raise _room_not_found()
        room, exam = found.room, found.exam
        settings = RoomSettings.from_db(room.settings)

        if await finalize_and_grade(
            db, now, SUBMIT_GRACE, room_id=room.id, student_id=student_id
        ):
            await db.commit()
        submissions = await submission_crud.get_student_submissions(
            db, room.id, student_id
        )
        active = next(
            (s for s in submissions if s.status == SubmissionStatus.DOING.value), None
        )
        finished = [s for s in submissions if s.status in _DONE_STATUSES]
        return RoomLookupResponse(
            room_code=room.room_code,
            name=room.name,
            exam_title=exam.title,
            subject=exam.subject,
            duration=exam.duration,
            question_count=found.question_count,
            start_time=room.start_time,
            end_time=room.end_time,
            join_deadline=join_deadline(room, settings),
            status=room_status(room, now),
            requires_password=room.password is not None,
            max_attempts=settings.max_attempts,
            attempts_used=len(finished),
            active_submission_id=active.id if active else None,
            last_submission_id=finished[-1].id if finished else None,
            anti_cheat=student_anti_cheat(settings.anti_cheat),
            server_time=now,
        )

    async def join_room(
        self,
        db: AsyncSession,
        student_id: UUID,
        room_code: str,
        password: str | None,
        now: datetime | None = None,
    ) -> JoinRoomResponse:
        """
        S2. Vào phòng: còn bài đang làm thì vào lại bài đó; nếu không thì kiểm tra
        giờ, mật khẩu, số lượt rồi nhận mã đề và tạo bài làm mới.
        """
        now = now or datetime.now(UTC)
        found = await submission_crud.get_room_by_code(
            db, normalize_room_code(room_code)
        )
        if found is None:
            raise _room_not_found()
        room = found.room
        settings = RoomSettings.from_db(room.settings)

        await finalize_and_grade(
            db, now, SUBMIT_GRACE, room_id=room.id, student_id=student_id
        )
        submissions = await submission_crud.get_student_submissions(
            db, room.id, student_id
        )
        active = next(
            (s for s in submissions if s.status == SubmissionStatus.DOING.value), None
        )
        if active is not None:
            await db.commit()
            return JoinRoomResponse(submission_id=active.id, resumed=True)

        ensure_room_joinable(room, settings, now)
        await self._check_password(room, student_id, password)

        used = sum(1 for s in submissions if s.status in _DONE_STATUSES)
        if used >= settings.max_attempts:
            raise CustomAPIException(
                status_code=status.HTTP_409_CONFLICT,
                code=StudentExamCodes.ATTEMPTS_EXCEEDED,
                message=f"Bạn đã dùng hết {settings.max_attempts} lượt làm bài của phòng này",
            )

        loads = await submission_crud.paper_loads(db, room.id)
        if not loads:
            raise CustomAPIException(
                status_code=status.HTTP_409_CONFLICT,
                code=StudentExamCodes.ROOM_NOT_READY,
                message="Phòng thi chưa có mã đề, hãy báo giáo viên",
            )
        submission = Submission(
            room_id=room.id,
            student_id=student_id,
            paper_id=pick_paper(loads, self._rng),
            started_at=now,
            status=SubmissionStatus.DOING.value,
        )
        db.add(submission)
        try:
            await db.commit()
        except IntegrityError:
            # Bấm "Vào phòng" hai lần cùng lúc: unique index chỉ cho một bài
            # đang làm, request đến sau vào lại bài của request trước.
            await db.rollback()
            submissions = await submission_crud.get_student_submissions(
                db, room.id, student_id
            )
            active = next(
                (s for s in submissions if s.status == SubmissionStatus.DOING.value),
                None,
            )
            if active is None:
                raise
            return JoinRoomResponse(submission_id=active.id, resumed=True)
        return JoinRoomResponse(submission_id=submission.id, resumed=False)

    async def get_submission(
        self,
        db: AsyncSession,
        student_id: UUID,
        submission_id: UUID,
        now: datetime | None = None,
    ) -> SubmissionResponse:
        """Đề và câu trả lời đã lưu của bài đang làm; nộp rồi thì chỉ tóm tắt."""
        now = now or datetime.now(UTC)
        await self._get_owned(db, student_id, submission_id)
        if await finalize_and_grade(db, now, SUBMIT_GRACE, submission_id=submission_id):
            await db.commit()
        row = await self._get_owned(db, student_id, submission_id)
        return await self._to_response(db, row, now)

    async def save_answers(
        self,
        db: AsyncSession,
        student_id: UUID,
        submission_id: UUID,
        answers: Sequence[AnswerItem],
        now: datetime | None = None,
    ) -> SaveAnswersResponse:
        now = now or datetime.now(UTC)
        row = await self._get_owned(db, student_id, submission_id, for_update=True)
        deadline = self._deadline(row)
        if row.submission.status != SubmissionStatus.DOING.value:
            await db.commit()
            raise _submission_finished(time_up=False)
        if now > deadline + SUBMIT_GRACE:
            await finalize_and_grade(db, now, SUBMIT_GRACE, submission_id=submission_id)
            await db.commit()
            raise _submission_finished(time_up=True)

        if answers:
            converted = await self._convert_answers(db, row, answers)
            await submission_crud.write_answers(db, submission_id, converted)
        answered = await submission_crud.count_answers(db, submission_id)
        await db.commit()
        return SaveAnswersResponse(
            saved_at=now, deadline=deadline, answered_count=answered
        )

    async def submit(
        self,
        db: AsyncSession,
        student_id: UUID,
        submission_id: UUID,
        answers: Sequence[AnswerItem],
        now: datetime | None = None,
    ) -> SubmissionResponse:
        """
        Nộp bài, kèm các câu trả lời chưa kịp lưu, rồi chấm luôn. Gọi lại khi đã
        nộp thì trả về bài đã nộp (không lỗi). Quá hạn nộp + grace thì bỏ các
        câu gửi kèm.
        """
        now = now or datetime.now(UTC)
        row = await self._get_owned(db, student_id, submission_id, for_update=True)
        submission = row.submission
        if submission.status == SubmissionStatus.DOING.value:
            deadline = self._deadline(row)
            if answers and now <= deadline + SUBMIT_GRACE:
                converted = await self._convert_answers(db, row, answers)
                await submission_crud.write_answers(db, submission_id, converted)
            submission.status = SubmissionStatus.SUBMITTED.value
            submission.submitted_at = min(now, deadline)
            await db.flush()
        if submission.status == SubmissionStatus.SUBMITTED.value:
            await grade_submissions(db, [submission_id])
        await db.commit()
        return await self._to_response(db, row, now)

    async def record_violation(
        self,
        db: AsyncSession,
        student_id: UUID,
        submission_id: UUID,
        event: CheatEvent,
        answers: Sequence[AnswerItem],
        now: datetime | None = None,
    ) -> ViolationResponse:
        """
        Ghi một lần rời trang làm bài. Vượt quá số lần cho phép (và phòng bật
        tự nộp) thì nộp bài ngay, kèm các câu trả lời gửi theo, rồi chấm luôn.
        """
        now = now or datetime.now(UTC)
        row = await self._get_owned(db, student_id, submission_id, for_update=True)
        submission = row.submission
        if submission.status != SubmissionStatus.DOING.value:
            await db.commit()
            raise _submission_finished(time_up=False)
        deadline = self._deadline(row)
        if now > deadline + SUBMIT_GRACE:
            await finalize_and_grade(db, now, SUBMIT_GRACE, submission_id=submission_id)
            await db.commit()
            raise _submission_finished(time_up=True)

        rules = RoomSettings.from_db(row.room.settings).anti_cheat
        logs = list(submission.cheat_logs or [])
        count = count_violations(logs)
        if answers:
            converted = await self._convert_answers(db, row, answers)
            await submission_crud.write_answers(db, submission_id, converted)

        exceeded = False
        if rules.detect_tab_switch and count < MAX_LOGGED_VIOLATIONS:
            logs.append(log_entry(event, now))
            count += 1
            exceeded = exceeds_limit(rules, count)
            if exceeded:
                logs.append(log_entry(CheatEvent.AUTO_SUBMIT, now))
                submission.status = SubmissionStatus.SUBMITTED.value
                submission.submitted_at = min(now, deadline)
            # Gán list mới để SQLAlchemy biết cột jsonb đã đổi.
            submission.cheat_logs = logs
            await db.flush()
            if exceeded:
                await grade_submissions(db, [submission_id])
        await db.commit()
        return ViolationResponse(
            violation_count=count,
            max_violations=rules.max_violations,
            auto_submitted=exceeded,
            status=SubmissionStatus.GRADED if exceeded else SubmissionStatus.DOING,
        )

    # ------------------------------------------------------------------

    async def _check_password(
        self, room: ExamRoom, student_id: UUID, password: str | None
    ) -> None:
        if room.password is None:
            return
        key = f"room_password_failures:{room.id}:{student_id}"
        failures = await _redis_get_int(key)
        if failures >= PASSWORD_MAX_FAILURES:
            raise CustomAPIException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                code=StudentExamCodes.TOO_MANY_PASSWORD_ATTEMPTS,
                message="Bạn nhập sai mật khẩu quá nhiều lần, hãy thử lại sau ít phút",
            )
        if password_matches(room.password, password):
            return
        if password:
            await _redis_count_failure(key)
        raise CustomAPIException(
            status_code=status.HTTP_403_FORBIDDEN,
            code=StudentExamCodes.WRONG_PASSWORD,
            message="Mật khẩu phòng thi không đúng"
            if password
            else "Phòng thi cần mật khẩu",
        )

    async def _get_owned(
        self,
        db: AsyncSession,
        student_id: UUID,
        submission_id: UUID,
        *,
        for_update: bool = False,
    ) -> SubmissionRow:
        row = await submission_crud.get_submission_row(
            db, submission_id, for_update=for_update
        )
        # Bài của người khác cũng báo "không tìm thấy": không lộ id bài làm.
        if row is None or row.submission.student_id != student_id:
            raise _submission_not_found()
        return row

    @staticmethod
    def _deadline(row: SubmissionRow) -> datetime:
        return submission_deadline(
            row.submission.started_at, row.exam.duration, row.room
        )

    async def _convert_answers(
        self, db: AsyncSession, row: SubmissionRow, answers: Sequence[AnswerItem]
    ) -> list[tuple[UUID, str | None]]:
        """Kiểm tra câu trả lời rồi đổi nhãn hiển thị -> nhãn gốc để lưu."""
        slots = {
            question.id: (slot, question)
            for slot, question in await submission_crud.get_paper_questions(
                db, row.paper.id
            )
            if not question.is_passage
        }
        converted: list[tuple[UUID, str | None]] = []
        for item in answers:
            found = slots.get(item.question_id)
            if found is None:
                raise _invalid_answer(item.question_id, "Câu hỏi không có trong đề")
            slot, question = found
            try:
                normalized = normalize_answer(
                    question.question_type,
                    item.answer,
                    display_labels(question, slot.option_order),
                )
                original = answer_to_original(
                    question.question_type, normalized, slot.option_order
                )
            except ValueError as e:
                raise _invalid_answer(item.question_id, str(e)) from e
            converted.append((question.id, original))
        return converted

    async def _to_response(
        self, db: AsyncSession, row: SubmissionRow, now: datetime
    ) -> SubmissionResponse:
        submission = row.submission
        doing = submission.status == SubmissionStatus.DOING.value
        questions: list[ExamQuestion] = []
        answers: dict[str, str] = {}
        if doing:
            slots = await submission_crud.get_paper_questions(db, row.paper.id)
            questions = build_exam_questions(slots)
            orders = {question.id: (slot, question) for slot, question in slots}
            for question_id, stored in (
                await submission_crud.get_answers(db, submission.id)
            ).items():
                found = orders.get(question_id)
                if found is None:
                    continue
                slot, question = found
                try:
                    shown = answer_to_display(
                        question.question_type, stored, slot.option_order
                    )
                except ValueError:
                    logger.warning(
                        "Câu trả lời đã lưu không khớp mã đề: submission=%s question=%s",
                        submission.id,
                        question_id,
                    )
                    continue
                if shown:
                    answers[str(question_id)] = shown
            question_count = sum(1 for q in questions if not q.is_passage)
            answered_count = len(answers)
        else:
            question_count = await submission_crud.count_paper_questions(
                db, row.paper.id
            )
            answered_count = await submission_crud.count_answers(db, submission.id)

        settings = RoomSettings.from_db(row.room.settings)
        room_state = room_status(row.room, now)
        graded = submission.status == SubmissionStatus.GRADED.value
        show_score = graded and result_visible(settings.show_score, room_state, True)
        show_answers = graded and result_visible(
            settings.show_answers, room_state, True
        )
        result: SubmissionResult | None = None
        review: list[ReviewQuestion] = []
        if show_score or show_answers:
            slots = await submission_crud.get_paper_questions(db, row.paper.id)
            stored = await submission_crud.get_answer_rows(db, submission.id)
            if show_score:
                result = SubmissionResult(
                    score=round_score(submission.total_score) or 0.0,
                    max_score=round_score(
                        await submission_crud.exam_max_score(db, row.exam.id)
                    )
                    or 0.0,
                    correct_count=sum(
                        1 for answer in stored.values() if answer.is_correct
                    ),
                )
            if show_answers:
                review = build_review(slots, stored, with_scores=show_score)

        return SubmissionResponse(
            id=submission.id,
            status=submission.status,
            room_name=row.room.name,
            room_code=row.room.room_code,
            exam_title=row.exam.title,
            subject=row.exam.subject,
            duration=row.exam.duration,
            paper_code=row.paper.paper_code,
            started_at=submission.started_at,
            deadline=self._deadline(row),
            submitted_at=submission.submitted_at,
            server_time=now,
            question_count=question_count,
            answered_count=answered_count,
            questions=questions,
            answers=answers,
            score_visibility=settings.show_score,
            answers_visibility=settings.show_answers,
            room_end_time=row.room.end_time,
            result=result,
            review=review,
            anti_cheat=student_anti_cheat(settings.anti_cheat),
            violation_count=count_violations(submission.cheat_logs),
            auto_submitted=auto_submitted(submission.cheat_logs),
        )


def _invalid_answer(question_id: UUID, reason: str) -> CustomAPIException:
    return CustomAPIException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        code=StudentExamCodes.INVALID_ANSWER,
        message=reason,
        details={"questionId": str(question_id)},
    )


async def _redis_get_int(key: str) -> int:
    try:
        value = await redis_client.get(key)
    except RedisError:
        # Redis chỉ dùng để chống dò mật khẩu: hỏng thì vẫn cho vào phòng.
        logger.warning("Không đọc được bộ đếm sai mật khẩu (Redis lỗi)", exc_info=True)
        return 0
    return int(value or 0)


async def _redis_count_failure(key: str) -> None:
    try:
        # Cửa sổ tính từ lần sai đầu tiên, không gia hạn ở các lần sai sau.
        if await redis_client.incr(key) == 1:
            await redis_client.expire(key, int(PASSWORD_FAILURE_WINDOW.total_seconds()))
    except RedisError:
        logger.warning("Không ghi được bộ đếm sai mật khẩu (Redis lỗi)", exc_info=True)


student_exam_service = StudentExamService()
