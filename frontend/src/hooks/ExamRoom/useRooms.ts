import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getRoomsApi } from '@/api/examRoom/getRooms.api';
import type { RoomListParams } from '@/Models/examRoom.model';

export const useRooms = (params: RoomListParams) => {
  const query = useQuery({
    queryKey: ['rooms', 'list', params],
    queryFn: () => getRoomsApi(params),
    placeholderData: keepPreviousData,
    // Số học sinh đã vào / đã nộp thay đổi trong lúc thi.
    refetchInterval: 60_000,
  });
  return {
    data: query.data?.data.data,
    isPending: query.isPending,
    isError: query.isError,
    refetch: query.refetch,
  };
};
