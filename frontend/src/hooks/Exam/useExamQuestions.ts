import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getExamQuestionsApi,
  removeQuestionFromExamApi,
} from '@/api/exam/examQuestions.api';
import { apiErrorMessage } from '@/utils/apiErrorMessage';

export const useExamQuestions = (examId: string | null) => {
  const query = useQuery({
    queryKey: ['exam-questions', examId],
    queryFn: () => getExamQuestionsApi(examId as string),
    enabled: !!examId,
  });
  return {
    data: query.data?.data.data,
    isPending: query.isPending,
    error: query.error,
  };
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
    // Thông báo lỗi do ExamQuestionsSheet hiển thị ngay trong tấm câu hỏi.
    onError: (error) => console.error(apiErrorMessage(error) ?? error),
  });
};
