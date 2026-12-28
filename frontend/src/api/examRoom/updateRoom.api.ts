import axiosClient from '../config/axiosClient';
import type { ApiResponse } from '@/schemas/response/apiResponse';
import type {
  ExamRoomDetail,
  UpdateRoomPayload,
} from '@/Models/examRoom.model';

export const updateRoomApi = async (
  roomId: string,
  payload: UpdateRoomPayload
) =>
  await axiosClient.patch<ApiResponse<ExamRoomDetail>>(
    `/rooms/${roomId}`,
    payload
  );

export const closeRoomApi = async (roomId: string) =>
  await axiosClient.post<ApiResponse<ExamRoomDetail>>(`/rooms/${roomId}/close`);

export const deleteRoomApi = async (roomId: string) =>
  await axiosClient.delete<ApiResponse<null>>(`/rooms/${roomId}`);
