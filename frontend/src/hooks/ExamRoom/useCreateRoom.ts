import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createRoomApi } from '@/api/examRoom/createRoom.api';
import type { CreateRoomPayload } from '@/Models/examRoom.model';

export const useCreateRoom = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateRoomPayload) => createRoomApi(payload),
    onSuccess: (_, payload) => {
      queryClient.invalidateQueries({ queryKey: ['exams'] }); // mã phòng ở bảng đề
      queryClient.invalidateQueries({ queryKey: ['rooms'] });
      // Đề vừa có phòng -> bị khoá câu hỏi.
      queryClient.invalidateQueries({
        queryKey: ['exam-questions', payload.examId],
      });
    },
    // Thông báo lỗi do CreateRoomSheet hiển thị ngay trong form.
  });
};
