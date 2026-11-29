import type { ApiResponse } from '../../schemas/response/apiResponse';
import axiosClient from '../config/axiosClient';

export const refreshTokenApi = async () => {
  return await axiosClient.post<ApiResponse<string>>(
    '/auth/refresh',
    {},
    { withCredentials: true }
  );
};
