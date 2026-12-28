import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import {
  closeRoomApi,
  deleteRoomApi,
  updateRoomApi,
} from '@/api/examRoom/updateRoom.api';
import type {
  ExamRoomDetail,
  UpdateRoomPayload,
} from '@/Models/examRoom.model';

/** Ghi luôn kết quả mới vào cache chi tiết, rồi làm mới danh sách. */
function storeRoom(queryClient: QueryClient, room: ExamRoomDetail) {
  queryClient.setQueryData(['rooms', 'detail', room.id], room);
  queryClient.invalidateQueries({ queryKey: ['rooms', 'list'] });
  // Đóng phòng nộp và chấm các bài đang làm; đổi giờ thì có thể có bài quá hạn.
  queryClient.invalidateQueries({
    queryKey: ['rooms', 'submissions', room.id],
  });
}

export const useUpdateRoom = (roomId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpdateRoomPayload) => updateRoomApi(roomId, payload),
    onSuccess: (res) => storeRoom(queryClient, res.data.data),
  });
};

export const useCloseRoom = (roomId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => closeRoomApi(roomId),
    onSuccess: (res) => storeRoom(queryClient, res.data.data),
  });
};

export const useDeleteRoom = (roomId: string, examId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => deleteRoomApi(roomId),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['rooms', 'detail', roomId] });
      queryClient.invalidateQueries({ queryKey: ['rooms', 'list'] });
      // Mã phòng ở bảng đề; đề hết phòng thì câu hỏi được mở khoá lại.
      queryClient.invalidateQueries({ queryKey: ['exams'] });
      queryClient.invalidateQueries({ queryKey: ['exam-questions', examId] });
    },
  });
};
