import axiosClient from '../config/axiosClient';
import type { ApiResponse } from '@/schemas/response/apiResponse';
import type { ExamQuestions } from '@/Models/exams.model';

export const getExamQuestionsApi = async (examId: string) =>
  await axiosClient.get<ApiResponse<ExamQuestions>>(`/exams/${examId}/questions`);

export const removeQuestionFromExamApi = async (examId: string, questionId: string) =>
  await axiosClient.delete<ApiResponse<null>>(
    `/exams/${examId}/questions/${questionId}`
  );
