import { useMutation, useQueryClient } from '@tanstack/react-query';
import { updateExamStatusApi } from '@/api/exam/updateExamStatus.api';
import type { ExamStatus } from '@/Models/exams.model';

export const useUpdateExamStatus = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ examId, status }: { examId: string; status: ExamStatus }) =>
      updateExamStatusApi(examId, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['exams'] }),
  });
};
