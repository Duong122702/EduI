import { getAllQuestions } from '@/api/question/getAll.api';
import { QUESTION_LEVELS } from '@/constants/levelScale';
import type { GetQuestionsParams } from '@/schemas/payload/questionParamPayload.type';
import { keepPreviousData, useQueries } from '@tanstack/react-query';

/**
 * Đếm số câu theo từng mức độ cho bộ lọc hiện tại (bỏ qua bộ lọc mức độ và trang).
 * Backend chưa có API thống kê nên mỗi mức gọi get_all với page_size = 1 và đọc `total`.
 * Key bắt đầu bằng 'questions' để tự làm mới khi thêm / sửa / xóa câu hỏi.
 */
export const useLevelDistribution = (params: GetQuestionsParams) => {
  const base: GetQuestionsParams = {
    subject: params.subject,
    question_type: params.question_type,
    content: params.content,
    page: 1,
    page_size: 1,
  };
  const levels = ['', ...QUESTION_LEVELS];

  const results = useQueries({
    queries: levels.map((level) => {
      const query = { ...base, level };
      return {
        queryKey: ['questions', 'count', query],
        queryFn: () => getAllQuestions(query),
        placeholderData: keepPreviousData,
        staleTime: 5 * 60 * 1000,
      };
    }),
  });

  const counts = results.map((r) => r.data?.data.data.total ?? 0);
  const [total, ...byLevel] = counts;
  const leveled = byLevel.reduce((sum, n) => sum + n, 0);

  return {
    isPending: results.some((r) => r.isPending),
    total,
    byLevel: QUESTION_LEVELS.map((level, i) => ({ level, count: byLevel[i] })),
    unleveled: Math.max(total - leveled, 0),
  };
};
