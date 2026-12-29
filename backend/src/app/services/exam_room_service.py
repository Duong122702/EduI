"""
Nghiệp vụ phòng thi phía giáo viên: tạo phòng (kèm sinh mã đề), xem danh sách,
xem chi tiết, sửa, đóng sớm và xoá phòng.

Phòng thi gắn với đúng một đề `published`. Mã đề thuộc phòng và được sinh một
lần khi tạo phòng (xem paper_shuffle_service). Trạng thái phòng không lưu mà
suy ra từ thời gian; phòng đã kết thúc / đã đóng không mở lại được.
"""

import secrets
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from fastapi import status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.constant.codes import ExamRoomCodes
from src.app.constant.statuses import (
    ExamStatus,
    RoomStatus,
    SubmissionStatus,
    resolve_exam_status,
)
from src.app.core.exceptions import CustomAPIException
from src.app.crud.crud_exam_rooms import RoomRow, exam_room_crud
from src.app.crud.crud_exams import ExamCRUD
from src.app.crud.crud_submissions import RoomSubmissionRow, submission_crud
from src.app.model.exam_papers import ExamPaper
from src.app.model.exam_rooms import ExamRoom
from src.app.model.paper_questions import PaperQuestion
from src.app.schemas.exam_room.create_room_schema import CreateRoomSchema
from src.app.schemas.exam_room.response.room_response import (
    PaperSummary,
    RoomDetailResponse,
    RoomListResponse,
    RoomResponse,
    RoomSubmissionItem,
    RoomSubmissionsResponse,
    ScoreStats,
)
from src.app.schemas.exam_room.room_filter_schema import RoomFilter
from src.app.schemas.exam_room.room_settings import RoomSettings
from src.app.schemas.exam_room.update_room_schema import UpdateRoomSchema
from src.app.services.anti_cheat import (
    auto_submitted,
    count_violations,
    violation_times,
)
from src.app.services.exam_service import ensure_exam_ready, exam_service
from src.app.services.grading_service import (
    finalize_and_grade,
    grade_pending,
    round_score,
)
from src.app.services.paper_shuffle_service import (
    GeneratedPaper,
    ShuffleConfig,
    ShuffleItem,
    generate_papers,
)

# Bỏ các ký tự dễ nhầm khi đọc / gõ: 0-O, 1-I-L.
ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
ROOM_CODE_LENGTH = 6
# Cho phép giờ bắt đầu lùi một chút so với hiện tại (lệch đồng hồ, điền form chậm).
START_TIME_TOLERANCE = timedelta(minutes=5)
_ROOM_CODE_ATTEMPTS = 10
_ROOM_CODE_CONSTRAINT = "uq_exam_rooms_room_code"


def room_status(room: ExamRoom, now: datetime) -> RoomStatus:
    """Khớp crud_exam_rooms.status_condition."""
    if room.closed_at is not None:
        return RoomStatus.CLOSED
    if now < room.start_time:
        return RoomStatus.SCHEDULED
    if now < room.end_time:
        return RoomStatus.ONGOING
    return RoomStatus.ENDED


def generate_room_code() -> str:
    return "".join(secrets.choice(ROOM_CODE_ALPHABET) for _ in range(ROOM_CODE_LENGTH))


def validate_time_window(
    start_time: datetime, end_time: datetime, duration_minutes: int, now: datetime
) -> None:
    if start_time < now - START_TIME_TOLERANCE:
        raise CustomAPIException(
            status_code=status.HTTP_400_BAD_REQUEST,
            code=ExamRoomCodes.START_IN_PAST,
            message="Giờ bắt đầu đã ở trong quá khứ",
        )
    if end_time - start_time < timedelta(minutes=duration_minutes):
        raise CustomAPIException(
            status_code=status.HTTP_400_BAD_REQUEST,
            code=ExamRoomCodes.WINDOW_TOO_SHORT,
            message=f"Thời gian mở phòng phải dài ít nhất bằng thời lượng làm bài ({duration_minutes} phút)",
        )


def _room_not_found() -> CustomAPIException:
    return CustomAPIException(
        status_code=status.HTTP_404_NOT_FOUND,
        code=ExamRoomCodes.ROOM_NOT_FOUND,
        message="Phòng thi không tồn tại",
    )


def _build_papers(
    papers: list[GeneratedPaper], room_id: UUID | None = None
) -> list[ExamPaper]:
    return [
        ExamPaper(
            room_id=room_id,
            paper_code=paper.paper_code,
            paper_questions=[
                PaperQuestion(
                    exam_question_id=slot.exam_question_id,
                    question_order=slot.question_order,
                    option_order=slot.option_order,
                )
                for slot in paper.slots
            ],
        )
        for paper in papers
    ]


def _build_room(
    room_id: UUID,
    exam_id: UUID,
    room_code: str,
    data: CreateRoomSchema,
    papers: list[GeneratedPaper],
) -> ExamRoom:
    return ExamRoom(
        id=room_id,
        exam_id=exam_id,
        name=data.name,
        room_code=room_code,
        start_time=data.start_time,
        end_time=data.end_time,
        password=data.password,
        settings=data.settings.to_db(),
        papers=_build_papers(papers),
    )


async def _generate_room_papers(
    db: AsyncSession, exam_id: UUID, settings: RoomSettings, room_id: UUID
) -> list[GeneratedPaper]:
    rows = await ExamCRUD().get_exam_question_rows(db, exam_id)
    ensure_exam_ready(q for _, q in rows)
    items = [ShuffleItem.from_row(link, question) for link, question in rows]
    config = ShuffleConfig(
        num_papers=settings.num_papers,
        shuffle_questions=settings.shuffle_questions,
        shuffle_options=settings.shuffle_options,
    )
    # Seed theo room_id: cùng phòng, cùng cấu hình thì ra đúng các mã đề cũ.
    return generate_papers(items, config, seed=str(room_id))


# --- Sửa phòng (R7) ------------------------------------------------------------

_FINISHED = (RoomStatus.ENDED, RoomStatus.CLOSED)
_STATUS_PHRASE = {
    RoomStatus.SCHEDULED: "Phòng chưa bắt đầu",
    RoomStatus.ONGOING: "Phòng đang thi",
    RoomStatus.ENDED: "Phòng đã kết thúc",
    RoomStatus.CLOSED: "Phòng đã đóng",
}
# Cấu hình quyết định nội dung các mã đề: đổi thì phải sinh lại mã đề.
_PAPER_SETTINGS = ("num_papers", "shuffle_questions", "shuffle_options")
# Luật làm bài: chỉ đổi trước giờ thi, đổi giữa chừng là bất công với học sinh.
_RULE_SETTINGS = ("max_attempts", "anti_cheat")

# Tên trường (camelCase, khớp API) -> cách gọi trong thông báo lỗi.
FIELD_LABELS = {
    "startTime": "giờ bắt đầu",
    "endTime": "giờ kết thúc",
    "password": "mật khẩu",
    "papers": "trộn đề và số mã đề",
    "lateJoinMinutes": "giới hạn vào muộn",
    "rules": "luật làm bài (số lượt, chống gian lận)",
}


@dataclass
class RoomUpdatePlan:
    """Các cột cần ghi (chỉ những cột thật sự đổi) và có sinh lại mã đề không."""

    values: dict[str, Any] = field(default_factory=dict)
    regenerate_papers: bool = False


def plan_room_update(
    room: ExamRoom, data: UpdateRoomSchema, duration_minutes: int, now: datetime
) -> RoomUpdatePlan:
    """
    Quyết định phần nào của phòng được sửa theo trạng thái hiện tại.

    | Trường                       | Chưa bắt đầu | Đang thi        | Kết thúc / Đã đóng |
    |------------------------------|--------------|-----------------|--------------------|
    | Tên, xem điểm, xem đáp án    | được         | được            | được               |
    | Giờ bắt đầu                  | được         | không           | không              |
    | Giờ kết thúc                 | được         | chỉ kéo dài     | không (không mở lại) |
    | Mật khẩu, giới hạn vào muộn  | được         | được            | không              |
    | Trộn đề, số mã đề            | được (sinh lại mã đề) | không  | không              |
    | Số lượt làm, chống gian lận  | được         | không           | không              |

    Gửi một trường khoá mà giá trị không đổi thì không sao: form gửi cả cấu hình.
    """
    current_status = room_status(room, now)
    plan = RoomUpdatePlan()
    locked: list[str] = []
    sent = data.model_fields_set

    def check(key: str, allowed: bool) -> bool:
        if not allowed:
            locked.append(key)
        return allowed

    if "name" in sent and data.name != room.name:
        plan.values["name"] = data.name

    if "start_time" in sent and data.start_time != room.start_time:
        if check("startTime", current_status == RoomStatus.SCHEDULED):
            plan.values["start_time"] = data.start_time

    if "end_time" in sent and data.end_time != room.end_time:
        if check("endTime", current_status not in _FINISHED):
            if current_status == RoomStatus.ONGOING and data.end_time < room.end_time:
                raise CustomAPIException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    code=ExamRoomCodes.END_TIME_SHORTENED,
                    message="Phòng đang thi chỉ được kéo dài giờ kết thúc. Muốn dừng sớm thì đóng phòng.",
                )
            plan.values["end_time"] = data.end_time

    if "password" in sent and data.password != room.password:
        if check("password", current_status not in _FINISHED):
            plan.values["password"] = data.password

    if "settings" in sent and data.settings is not None:
        current = RoomSettings.from_db(room.settings)
        new = data.settings

        def differs(names: tuple[str, ...]) -> bool:
            return any(getattr(new, n) != getattr(current, n) for n in names)

        if differs(_PAPER_SETTINGS) and check(
            "papers", current_status == RoomStatus.SCHEDULED
        ):
            plan.regenerate_papers = True
        if new.late_join_minutes != current.late_join_minutes:
            check("lateJoinMinutes", current_status not in _FINISHED)
        if differs(_RULE_SETTINGS):
            check("rules", current_status == RoomStatus.SCHEDULED)
        if new.to_db() != current.to_db():
            plan.values["settings"] = new.to_db()

    if locked:
        raise CustomAPIException(
            status_code=status.HTTP_409_CONFLICT,
            code=ExamRoomCodes.ROOM_FIELD_LOCKED,
            message=f"{_STATUS_PHRASE[current_status]} nên không đổi được "
            + ", ".join(FIELD_LABELS[key] for key in locked),
            details={"fields": locked, "status": current_status.value},
        )

    if current_status == RoomStatus.SCHEDULED and (
        "start_time" in plan.values or "end_time" in plan.values
    ):
        validate_time_window(
            plan.values.get("start_time", room.start_time),
            plan.values.get("end_time", room.end_time),
            duration_minutes,
            now,
        )
    return plan


def _to_response(row: RoomRow, now: datetime) -> RoomResponse:
    return RoomResponse(
        id=row.room.id,
        exam_id=row.exam.id,
        exam_title=row.exam.title,
        subject=row.exam.subject,
        duration=row.exam.duration,
        name=row.room.name,
        room_code=row.room.room_code,
        password=row.room.password,
        start_time=row.room.start_time,
        end_time=row.room.end_time,
        closed_at=row.room.closed_at,
        created_at=row.room.created_at,
        status=room_status(row.room, now),
        settings=RoomSettings.from_db(row.room.settings),
        paper_count=row.paper_count,
        participant_count=row.participant_count,
        submitted_count=row.submitted_count,
    )


class ExamRoomService:
    async def create_room(
        self,
        db: AsyncSession,
        teacher_id: UUID,
        data: CreateRoomSchema,
        now: datetime | None = None,
    ) -> RoomDetailResponse:
        """
        R1. Tạo phòng thi cho một đề published của giáo viên, sinh luôn các mã đề.
        Phòng, mã đề và vị trí câu trong mã đề được ghi trong một transaction.
        """
        now = now or datetime.now(UTC)
        exam = await exam_service.get_owned_exam(db, data.exam_id, teacher_id)
        if resolve_exam_status(exam.status) != ExamStatus.PUBLISHED:
            raise CustomAPIException(
                status_code=status.HTTP_409_CONFLICT,
                code=ExamRoomCodes.EXAM_NOT_PUBLISHED,
                message="Chỉ đề đã chốt (published) mới tạo được phòng thi",
            )
        rows = await ExamCRUD().get_exam_question_rows(db, exam.id)
        ensure_exam_ready(q for _, q in rows)
        validate_time_window(data.start_time, data.end_time, exam.duration, now)

        items = [ShuffleItem.from_row(link, question) for link, question in rows]
        config = ShuffleConfig(
            num_papers=data.settings.num_papers,
            shuffle_questions=data.settings.shuffle_questions,
            shuffle_options=data.settings.shuffle_options,
        )
        exam_id = exam.id  # rollback làm hết hạn các object ORM: giữ id lại trước

        for _ in range(_ROOM_CODE_ATTEMPTS):
            room_code = generate_room_code()
            if await exam_room_crud.room_code_exists(db, room_code):
                continue
            room_id = uuid.uuid4()
            # Seed theo room_id: sinh lại cho cùng phòng vẫn ra đúng các mã đề này.
            papers = generate_papers(items, config, seed=str(room_id))
            db.add(_build_room(room_id, exam_id, room_code, data, papers))
            try:
                await db.commit()
            except IntegrityError as exc:
                await db.rollback()
                # Hai yêu cầu cùng lấy trúng một mã phòng: thử mã khác.
                if _ROOM_CODE_CONSTRAINT in str(exc.orig):
                    continue
                raise
            return await self.get_room_detail(db, room_id, teacher_id, now)

        raise CustomAPIException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            code=ExamRoomCodes.ROOM_CODE_EXHAUSTED,
            message="Không sinh được mã phòng, vui lòng thử lại",
        )

    async def list_rooms(
        self,
        db: AsyncSession,
        teacher_id: UUID,
        params: RoomFilter,
        page: int = 1,
        page_size: int = 10,
        now: datetime | None = None,
    ) -> RoomListResponse:
        """R4. Danh sách phòng thi của các đề do giáo viên tạo."""
        now = now or datetime.now(UTC)
        await _finalize_expired(db, now, teacher_id=teacher_id)
        rows, total = await exam_room_crud.list_room_rows(
            db, teacher_id, params, now, page, page_size
        )
        return RoomListResponse(
            rooms=[_to_response(row, now) for row in rows], total=total
        )

    async def _get_owned_row(
        self,
        db: AsyncSession,
        room_id: UUID,
        teacher_id: UUID,
        *,
        for_update: bool = False,
    ) -> RoomRow:
        row = await exam_room_crud.get_room_row(db, room_id, for_update=for_update)
        if row is None:
            raise _room_not_found()
        if row.exam.created_by != teacher_id:
            raise CustomAPIException(
                status_code=status.HTTP_403_FORBIDDEN,
                code="FORBIDDEN",
                message="Bạn không có quyền thao tác trên phòng thi này",
            )
        return row

    async def get_room_detail(
        self,
        db: AsyncSession,
        room_id: UUID,
        teacher_id: UUID,
        now: datetime | None = None,
    ) -> RoomDetailResponse:
        """R5. Chi tiết phòng: cấu hình, mật khẩu, các mã đề, số học sinh."""
        now = now or datetime.now(UTC)
        await _finalize_expired(db, now, teacher_id=teacher_id, room_id=room_id)
        row = await self._get_owned_row(db, room_id, teacher_id)
        papers = await exam_room_crud.get_paper_summaries(db, room_id)
        return RoomDetailResponse(
            **_to_response(row, now).model_dump(),
            papers=[
                PaperSummary(
                    id=paper.id, paper_code=paper.paper_code, question_count=count
                )
                for paper, count in papers
            ],
        )

    async def update_room(
        self,
        db: AsyncSession,
        room_id: UUID,
        teacher_id: UUID,
        data: UpdateRoomSchema,
        now: datetime | None = None,
    ) -> RoomDetailResponse:
        """R7. Sửa phòng; phần nào được sửa tuỳ trạng thái (xem plan_room_update)."""
        now = now or datetime.now(UTC)
        row = await self._get_owned_row(db, room_id, teacher_id, for_update=True)
        room = row.room
        plan = plan_room_update(room, data, row.exam.duration, now)
        if not plan.values:
            # Không có gì để ghi: commit chỉ để nhả khoá dòng (session không
            # expire object khi commit, khác với rollback).
            await db.commit()
            return await self.get_room_detail(db, room_id, teacher_id, now)

        if plan.regenerate_papers:
            # Phòng chưa bắt đầu thì chưa có bài làm; kiểm tra lại cho chắc vì
            # bài làm trỏ vào mã đề (RESTRICT).
            if await exam_room_crud.has_submissions(db, room_id):
                raise _has_submissions("đổi cách trộn đề")
            settings = RoomSettings.from_db(plan.values["settings"])
            papers = await _generate_room_papers(db, row.exam.id, settings, room_id)
            await exam_room_crud.delete_papers(db, room_id)
            db.add_all(_build_papers(papers, room_id))

        for column, value in plan.values.items():
            setattr(room, column, value)
        await db.commit()
        return await self.get_room_detail(db, room_id, teacher_id, now)

    async def close_room(
        self,
        db: AsyncSession,
        room_id: UUID,
        teacher_id: UUID,
        now: datetime | None = None,
    ) -> RoomDetailResponse:
        """
        R8. Đóng phòng sớm, vĩnh viễn (không mở lại). Bài đang làm được nộp hộ
        tại thời điểm đóng và chấm luôn.
        """
        now = now or datetime.now(UTC)
        row = await self._get_owned_row(db, room_id, teacher_id, for_update=True)
        current = room_status(row.room, now)
        if current in _FINISHED:
            raise CustomAPIException(
                status_code=status.HTTP_409_CONFLICT,
                code=ExamRoomCodes.ROOM_FINISHED,
                message=f"{_STATUS_PHRASE[current]}, không cần đóng nữa",
            )
        row.room.closed_at = now
        # Bài đã quá hạn nộp: giờ nộp là hạn nộp; bài còn giờ: nộp tại lúc đóng.
        await submission_crud.finalize_expired(db, now, timedelta(0), room_id=room_id)
        await exam_room_crud.submit_doing_submissions(db, room_id, now)
        await grade_pending(db, room_id=room_id)
        await db.commit()
        return await self.get_room_detail(db, room_id, teacher_id, now)

    async def list_room_submissions(
        self,
        db: AsyncSession,
        room_id: UUID,
        teacher_id: UUID,
        now: datetime | None = None,
    ) -> RoomSubmissionsResponse:
        """R10. Bảng điểm của phòng: mọi bài làm kèm điểm và thống kê."""
        now = now or datetime.now(UTC)
        row = await self._get_owned_row(db, room_id, teacher_id)
        await _finalize_expired(db, now, room_id=room_id)
        rows = await submission_crud.list_room_submissions(db, room_id)
        max_score = await submission_crud.exam_max_score(db, row.exam.id)
        papers = await exam_room_crud.get_paper_summaries(db, room_id)

        attempts: dict[UUID, int] = {}
        items: list[RoomSubmissionItem] = []
        for item in sorted(rows, key=lambda r: r.submission.started_at):
            student_id = item.submission.student_id
            attempts[student_id] = attempts.get(student_id, 0) + 1
            items.append(_submission_item(item, attempts[student_id]))
        order = {item.submission.id: index for index, item in enumerate(rows)}
        items.sort(key=lambda item: order[item.id])

        scores = [item.score for item in items if item.score is not None]
        return RoomSubmissionsResponse(
            max_score=round_score(max_score) or 0.0,
            question_count=papers[0][1] if papers else 0,
            stats=ScoreStats(
                graded_count=len(scores),
                average=round(sum(scores) / len(scores), 2) if scores else None,
                highest=max(scores) if scores else None,
                lowest=min(scores) if scores else None,
            ),
            submissions=items,
        )

    async def delete_room(
        self,
        db: AsyncSession,
        room_id: UUID,
        teacher_id: UUID,
        now: datetime | None = None,
    ) -> None:
        """
        R9. Xoá phòng khi chưa có bài làm nào và phòng không đang thi.
        Đề hết phòng thì câu hỏi của đề được mở khoá lại.
        """
        now = now or datetime.now(UTC)
        row = await self._get_owned_row(db, room_id, teacher_id, for_update=True)
        if room_status(row.room, now) == RoomStatus.ONGOING:
            raise CustomAPIException(
                status_code=status.HTTP_409_CONFLICT,
                code=ExamRoomCodes.ROOM_ONGOING,
                message="Phòng đang thi, không xoá được. Hãy đóng phòng trước.",
            )
        if row.participant_count or await exam_room_crud.has_submissions(db, room_id):
            raise _has_submissions("xoá")
        try:
            await exam_room_crud.delete_room(db, room_id)
            await db.commit()
        except IntegrityError as exc:
            # Học sinh vừa vào phòng đúng lúc xoá.
            await db.rollback()
            raise _has_submissions("xoá") from exc


async def _finalize_expired(db: AsyncSession, now: datetime, **scope: UUID) -> None:
    """
    Nộp hộ (và chấm) bài đã quá hạn nộp trước khi đếm số học sinh đang làm /
    đã nộp (không có tiến trình chạy nền nào làm việc này).
    """
    if await finalize_and_grade(db, now, **scope):
        await db.commit()


def _submission_item(row: RoomSubmissionRow, attempt: int) -> RoomSubmissionItem:
    submission = row.submission
    graded = submission.status == SubmissionStatus.GRADED.value
    return RoomSubmissionItem(
        id=submission.id,
        student_id=submission.student_id,
        student_name=row.student_name,
        student_email=row.student_email,
        attempt=attempt,
        paper_code=row.paper_code,
        status=submission.status,
        started_at=submission.started_at,
        submitted_at=submission.submitted_at,
        answered_count=row.answered_count,
        correct_count=row.correct_count,
        score=round_score(submission.total_score) if graded else None,
        violation_count=count_violations(submission.cheat_logs),
        violation_times=violation_times(submission.cheat_logs),
        auto_submitted=auto_submitted(submission.cheat_logs),
    )


def _has_submissions(action: str) -> CustomAPIException:
    return CustomAPIException(
        status_code=status.HTTP_409_CONFLICT,
        code=ExamRoomCodes.ROOM_HAS_SUBMISSIONS,
        message=f"Phòng đã có học sinh làm bài nên không {action} được",
    )


exam_room_service = ExamRoomService()
