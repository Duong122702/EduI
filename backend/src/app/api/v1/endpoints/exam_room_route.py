from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.app.api.deps import get_current_teacher
from src.app.core.database import get_db
from src.app.model.user import User
from src.app.schemas.exam_room.create_room_schema import CreateRoomSchema
from src.app.schemas.exam_room.response.room_response import (
    RoomDetailResponse,
    RoomListResponse,
    RoomSubmissionsResponse,
)
from src.app.schemas.exam_room.room_filter_schema import RoomFilter
from src.app.schemas.exam_room.update_room_schema import UpdateRoomSchema
from src.app.schemas.response import APIResponse
from src.app.services.exam_room_service import exam_room_service

router = APIRouter()


@router.post(
    "",
    response_model=APIResponse[RoomDetailResponse],
    status_code=status.HTTP_201_CREATED,
)
async def create_room_route(
    teacher: Annotated[User, Depends(get_current_teacher)],
    db: Annotated[AsyncSession, Depends(get_db)],
    data: CreateRoomSchema,
) -> APIResponse[RoomDetailResponse]:
    room = await exam_room_service.create_room(db, teacher.id, data)
    return APIResponse(data=room, message="Tạo phòng thi thành công")


@router.get(
    "",
    response_model=APIResponse[RoomListResponse],
    status_code=status.HTTP_200_OK,
)
async def list_rooms_route(
    teacher: Annotated[User, Depends(get_current_teacher)],
    db: Annotated[AsyncSession, Depends(get_db)],
    params: Annotated[RoomFilter, Depends()],
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 10,
) -> APIResponse[RoomListResponse]:
    rooms = await exam_room_service.list_rooms(db, teacher.id, params, page, page_size)
    return APIResponse(data=rooms, message="Lấy danh sách phòng thi thành công")


@router.get(
    "/{room_id}",
    response_model=APIResponse[RoomDetailResponse],
    status_code=status.HTTP_200_OK,
)
async def get_room_route(
    room_id: UUID,
    teacher: Annotated[User, Depends(get_current_teacher)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> APIResponse[RoomDetailResponse]:
    room = await exam_room_service.get_room_detail(db, room_id, teacher.id)
    return APIResponse(data=room, message="Lấy thông tin phòng thi thành công")


@router.get(
    "/{room_id}/submissions",
    response_model=APIResponse[RoomSubmissionsResponse],
    status_code=status.HTTP_200_OK,
)
async def list_room_submissions_route(
    room_id: UUID,
    teacher: Annotated[User, Depends(get_current_teacher)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> APIResponse[RoomSubmissionsResponse]:
    data = await exam_room_service.list_room_submissions(db, room_id, teacher.id)
    return APIResponse(data=data, message="Lấy bảng điểm phòng thi thành công")


@router.patch(
    "/{room_id}",
    response_model=APIResponse[RoomDetailResponse],
    status_code=status.HTTP_200_OK,
)
async def update_room_route(
    room_id: UUID,
    teacher: Annotated[User, Depends(get_current_teacher)],
    db: Annotated[AsyncSession, Depends(get_db)],
    data: UpdateRoomSchema,
) -> APIResponse[RoomDetailResponse]:
    room = await exam_room_service.update_room(db, room_id, teacher.id, data)
    return APIResponse(data=room, message="Đã lưu thay đổi của phòng thi")


@router.post(
    "/{room_id}/close",
    response_model=APIResponse[RoomDetailResponse],
    status_code=status.HTTP_200_OK,
)
async def close_room_route(
    room_id: UUID,
    teacher: Annotated[User, Depends(get_current_teacher)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> APIResponse[RoomDetailResponse]:
    room = await exam_room_service.close_room(db, room_id, teacher.id)
    return APIResponse(data=room, message="Đã đóng phòng thi")


@router.delete(
    "/{room_id}",
    response_model=APIResponse,
    status_code=status.HTTP_200_OK,
)
async def delete_room_route(
    room_id: UUID,
    teacher: Annotated[User, Depends(get_current_teacher)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> APIResponse:
    await exam_room_service.delete_room(db, room_id, teacher.id)
    return APIResponse(message="Đã xoá phòng thi")
