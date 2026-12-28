import axiosClient from '../config/axiosClient';
import type { ApiResponse } from '@/schemas/response/apiResponse';
import type { ExamStatus } from '@/Models/exams.model';

export const updateExamStatusApi = async (examId: string, status: ExamStatus) =>
  await axiosClient.patch<ApiResponse<{ id: string; status: ExamStatus }>>(
    `/exams/${examId}/status`,
    { status }
  );
