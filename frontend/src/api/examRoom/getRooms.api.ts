import axiosClient from '../config/axiosClient';
import type { ApiResponse } from '@/schemas/response/apiResponse';
import type { ExamRoomList, RoomListParams } from '@/Models/examRoom.model';

export const getRoomsApi = async (params: RoomListParams) => {
  const { page = 1, pageSize = 10, examId, status, search } = params;
  const query: Record<string, string | number> = { page, page_size: pageSize };
  if (examId) query.examId = examId;
  if (status) query.status = status;
  if (search?.trim()) query.search = search.trim();
  return await axiosClient.get<ApiResponse<ExamRoomList>>('/rooms', {
    params: query,
  });
};
