import { useMutation, useQueryClient } from '@tanstack/react-query';
import { deleteQuestionApi } from '@/api/question/deleteQuestion.api';

// axiosClient đã bóc lỗi thành body của backend: { success, error: { code, message } }
type DeleteError = { error?: { code?: string; message?: string }; message?: string };

export const useDeleteQuestion = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteQuestionApi(id),
    onSuccess: () => {
      // Refresh lại danh sách
      queryClient.invalidateQueries({ queryKey: ['questions'] });
    },
    onError: (error: DeleteError) => {
      // VD câu hỏi đang nằm trong đề thi (QUESTION_IN_USE): hiện đúng lý do từ server.
      const errorMessage =
        error?.error?.message || error?.message || 'Có lỗi xảy ra khi xóa';
      alert(errorMessage);
    },
  });
};
