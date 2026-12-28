import axiosClient from '../config/axiosClient';
import type { ApiResponse } from '@/schemas/response/apiResponse';
import type {
  CreateRoomPayload,
  ExamRoomDetail,
} from '@/Models/examRoom.model';

export const createRoomApi = async (payload: CreateRoomPayload) =>
  await axiosClient.post<ApiResponse<ExamRoomDetail>>('/rooms', payload);
