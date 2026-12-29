"""API của học sinh: tra cứu phòng, vào phòng, làm bài, nộp bài và ghi nhận rời trang."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Path, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.api.deps import get_current_student
from src.app.core.database import get_db
from src.app.model.user import User
from src.app.schemas.response import APIResponse
from src.app.schemas.student_exam.student_exam_response import (
    JoinRoomResponse,
    RoomLookupResponse,
    SaveAnswersResponse,
    SubmissionResponse,
    ViolationResponse,
)
from src.app.schemas.student_exam.student_exam_schema import (
    JoinRoomSchema,
    SaveAnswersSchema,
    SubmitSchema,
    ViolationSchema,
)
from src.app.services.anti_cheat import CheatEvent
from src.app.services.student_exam_service import student_exam_service

router = APIRouter()

RoomCode = Annotated[str, Path(min_length=1, max_length=32)]


@router.get(
    "/rooms/{room_code}",
    response_model=APIResponse[RoomLookupResponse],
    status_code=status.HTTP_200_OK,
)
async def lookup_room_route(
    room_code: RoomCode,
    student: Annotated[User, Depends(get_current_student)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> APIResponse[RoomLookupResponse]:
    room = await student_exam_service.lookup_room(db, student.id, room_code)
    return APIResponse(data=room, message="Lấy thông tin phòng thi thành công")


@router.post(
    "/rooms/{room_code}/join",
    response_model=APIResponse[JoinRoomResponse],
    status_code=status.HTTP_200_OK,
)
async def join_room_route(
    room_code: RoomCode,
    student: Annotated[User, Depends(get_current_student)],
    db: Annotated[AsyncSession, Depends(get_db)],
    data: JoinRoomSchema,
) -> APIResponse[JoinRoomResponse]:
    joined = await student_exam_service.join_room(
        db, student.id, room_code, data.password
    )
    return APIResponse(
        data=joined,
        message="Tiếp tục bài đang làm"
        if joined.resumed
        else "Vào phòng thi thành công",
    )


@router.get(
    "/submissions/{submission_id}",
    response_model=APIResponse[SubmissionResponse],
    status_code=status.HTTP_200_OK,
)
async def get_submission_route(
    submission_id: UUID,
    student: Annotated[User, Depends(get_current_student)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> APIResponse[SubmissionResponse]:
    submission = await student_exam_service.get_submission(
        db, student.id, submission_id
    )
    return APIResponse(data=submission, message="Lấy bài làm thành công")


@router.put(
    "/submissions/{submission_id}/answers",
    response_model=APIResponse[SaveAnswersResponse],
    status_code=status.HTTP_200_OK,
)
async def save_answers_route(
    submission_id: UUID,
    student: Annotated[User, Depends(get_current_student)],
    db: Annotated[AsyncSession, Depends(get_db)],
    data: SaveAnswersSchema,
) -> APIResponse[SaveAnswersResponse]:
    saved = await student_exam_service.save_answers(
        db, student.id, submission_id, data.answers
    )
    return APIResponse(data=saved, message="Đã lưu câu trả lời")


@router.post(
    "/submissions/{submission_id}/submit",
    response_model=APIResponse[SubmissionResponse],
    status_code=status.HTTP_200_OK,
)
async def submit_route(
    submission_id: UUID,
    student: Annotated[User, Depends(get_current_student)],
    db: Annotated[AsyncSession, Depends(get_db)],
    data: SubmitSchema,
) -> APIResponse[SubmissionResponse]:
    submission = await student_exam_service.submit(
        db, student.id, submission_id, data.answers
    )
    return APIResponse(data=submission, message="Đã nộp bài")


@router.post(
    "/submissions/{submission_id}/violations",
    response_model=APIResponse[ViolationResponse],
    status_code=status.HTTP_200_OK,
)
async def record_violation_route(
    submission_id: UUID,
    student: Annotated[User, Depends(get_current_student)],
    db: Annotated[AsyncSession, Depends(get_db)],
    data: ViolationSchema,
) -> APIResponse[ViolationResponse]:
    result = await student_exam_service.record_violation(
        db, student.id, submission_id, CheatEvent(data.type), data.answers
    )
    return APIResponse(
        data=result,
        message="Bài đã được nộp vì rời trang quá số lần cho phép"
        if result.auto_submitted
        else "Đã ghi nhận rời trang làm bài",
    )
