import { useQuery } from '@tanstack/react-query';
import { getRoomApi } from '@/api/examRoom/getRoom.api';

export type RoomErrorKind = 'not_found' | 'forbidden' | 'other';

/** Phân loại lỗi tải phòng: id sai trên URL (422) cũng coi là không tìm thấy. */
export function roomErrorKind(error: unknown): RoomErrorKind {
  const code = (error as { error?: { code?: string } } | null)?.error?.code;
  if (code === 'ROOM_NOT_FOUND' || code === 'VALIDATION_ERROR') {
    return 'not_found';
  }
  if (code === 'FORBIDDEN') return 'forbidden';
  return 'other';
}

export const useRoom = (roomId: string | undefined) =>
  useQuery({
    queryKey: ['rooms', 'detail', roomId],
    queryFn: async () => (await getRoomApi(roomId!)).data.data,
    enabled: !!roomId,
    // Số học sinh đã vào / đã nộp chỉ đổi khi phòng còn mở.
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === 'ongoing') return 30_000;
      if (status === 'scheduled') return 60_000;
      return false;
    },
    // Phòng không tồn tại / không phải của mình: thử lại cũng vô ích.
    retry: (count, error) => roomErrorKind(error) === 'other' && count < 2,
  });
