import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getExamQuestionsApi,
  removeQuestionFromExamApi,
} from '@/api/exam/examQuestions.api';

// axiosClient đã bóc lỗi thành body của backend: { success, error: { code, message } }
type ApiError = { error?: { code?: string; message?: string }; message?: string };

export const useExamQuestions = (examId: string | null) => {
  const query = useQuery({
    queryKey: ['exam-questions', examId],
    queryFn: () => getExamQuestionsApi(examId as string),
    enabled: !!examId,
  });
  return { data: query.data?.data.data, isPending: query.isPending, error: query.error };
};

export const useRemoveQuestionFromExam = (examId: string | null) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (questionId: string) =>
      removeQuestionFromExamApi(examId as string, questionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['exam-questions', examId] });
      queryClient.invalidateQueries({ queryKey: ['exams'] }); // cập nhật số câu ở bảng đề
    },
    onError: (error: ApiError) => {
      alert(error?.error?.message || error?.message || 'Không gỡ được câu hỏi khỏi đề');
    },
  });
};
