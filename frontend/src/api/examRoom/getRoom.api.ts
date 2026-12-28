import axiosClient from '../config/axiosClient';
import type { ApiResponse } from '@/schemas/response/apiResponse';
import type { ExamRoomDetail, RoomSubmissions } from '@/Models/examRoom.model';

export const getRoomApi = async (roomId: string) =>
  await axiosClient.get<ApiResponse<ExamRoomDetail>>(`/rooms/${roomId}`);

export const getRoomSubmissionsApi = async (roomId: string) =>
  await axiosClient.get<ApiResponse<RoomSubmissions>>(
    `/rooms/${roomId}/submissions`
  );
