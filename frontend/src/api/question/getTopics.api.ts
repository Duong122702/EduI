import axiosClient from '../config/axiosClient';
import type { ApiResponse } from '@/schemas/response/apiResponse';

// Các chủ đề đã có trong ngân hàng; truyền môn để chỉ lấy chủ đề của môn đó.
export const getTopics = async (subject?: string) => {
  return await axiosClient.get<ApiResponse<string[]>>('/questions/topics', {
    params: subject ? { subject } : undefined,
  });
};
