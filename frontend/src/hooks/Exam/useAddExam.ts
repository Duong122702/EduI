import { addExamApi } from '@/api/exam/addExam.api';
import type { addExamFormSchemaType } from '@/features/examroom/schemas/AddExamForm.schema';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiErrorMessage } from '@/utils/apiErrorMessage';

export const useAddExam = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: addExamFormSchemaType) => addExamApi(data),
    onSuccess: () => {
      //toast
      queryClient.invalidateQueries({ queryKey: ['exams'] });
    },
    // Màn hình tạo đề tự hiển thị lỗi; ở đây chỉ ghi lại để tiện gỡ lỗi.
    onError: (error) => {
      console.error(apiErrorMessage(error) ?? error);
    },
  });
};
