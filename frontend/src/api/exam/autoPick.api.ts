import axiosClient from '../config/axiosClient';
import type { ApiResponse } from '@/schemas/response/apiResponse';
import type { Question } from '@/Models/questions.model';
import type { QuestionLevel } from '@/constants/levelScale';

export interface AutoPickPayload {
  subject: string;
  /** Tỉ lệ % theo mức độ; tổng phải bằng 100. */
  levelRatios: Record<QuestionLevel, number>;
  /** Chỉ lấy câu thuộc ít nhất một chủ đề này; rỗng = mọi chủ đề. */
  topics: string[];
  /** Số câu cần cho từng phần (theo dạng câu). */
  partCounts: Record<string, number>;
}

export interface AutoPickLevelResult {
  level: QuestionLevel;
  wanted: number;
  picked: number;
  available: number;
}

export interface AutoPickPartResult {
  questionType: string;
  requested: number;
  picked: number;
  levels: AutoPickLevelResult[];
}

export interface AutoPickResult {
  /** Theo thứ tự trong đề: Phần I, II, III; mỗi phần từ dễ đến khó. */
  questions: Question[];
  parts: AutoPickPartResult[];
}

export const autoPickApi = async (payload: AutoPickPayload) => {
  return await axiosClient.post<ApiResponse<AutoPickResult>>(
    '/exams/auto-pick',
    payload
  );
};
