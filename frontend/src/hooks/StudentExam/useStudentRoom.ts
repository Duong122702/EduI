import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  getSubmissionApi,
  joinRoomApi,
  lookupRoomApi,
} from '@/api/studentExam/studentExam.api';
import type { CustomApiError } from '@/types/exception.type';

/** Mã lỗi backend trả về (interceptor reject bằng body `{ error: { code } }`). */
export function apiErrorCode(error: unknown): string | undefined {
  const body = error as { code?: string; error?: { code?: string } } | null;
  return body?.error?.code ?? body?.code;
}

/** Học sinh gõ thường / có khoảng trắng / gạch nối vẫn nhận (giống backend). */
export const normalizeRoomCode = (value: string) =>
  value.toUpperCase().replace(/[^A-Z0-9]/g, '');

export const studentRoomKey = (roomCode: string) =>
  ['student', 'room', roomCode] as const;
export const submissionKey = (submissionId: string) =>
  ['student', 'submission', submissionId] as const;

export const useRoomLookup = (roomCode: string | undefined) =>
  useQuery({
    queryKey: studentRoomKey(roomCode ?? ''),
    queryFn: async () => (await lookupRoomApi(roomCode!)).data.data,
    enabled: !!roomCode,
    // Phòng sắp mở: hỏi lại để nút "Vào phòng" tự bật khi tới giờ.
    refetchInterval: (query) =>
      query.state.data?.status === 'scheduled' ? 30_000 : false,
    retry: (count, error) =>
      !['ROOM_NOT_FOUND', 'FORBIDDEN'].includes(apiErrorCode(error) ?? '') &&
      count < 2,
  });

export const useJoinRoom = (roomCode: string) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return useMutation<
    Awaited<ReturnType<typeof joinRoomApi>>['data']['data'],
    CustomApiError,
    string | undefined
  >({
    mutationFn: async (password) =>
      (await joinRoomApi(roomCode, password)).data.data,
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: studentRoomKey(roomCode) });
      navigate(`/exam/${result.submissionId}`);
    },
    onError: (error) => {
      // Trạng thái phòng đã đổi (hết giờ, bị đóng...): tải lại để hiện đúng.
      if (
        [
          'ROOM_NOT_STARTED',
          'ROOM_ENDED',
          'ROOM_CLOSED',
          'JOIN_TOO_LATE',
          'ATTEMPTS_EXCEEDED',
        ].includes(apiErrorCode(error) ?? '')
      ) {
        queryClient.invalidateQueries({ queryKey: studentRoomKey(roomCode) });
      }
    },
  });
};

export const useSubmission = (submissionId: string | undefined) =>
  useQuery({
    queryKey: submissionKey(submissionId ?? ''),
    queryFn: async () => (await getSubmissionApi(submissionId!)).data.data,
    enabled: !!submissionId,
    // Đang làm bài: không tự tải lại, kẻo đè lên câu trả lời chưa kịp lưu.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: (count, error) =>
      apiErrorCode(error) !== 'SUBMISSION_NOT_FOUND' &&
      apiErrorCode(error) !== 'VALIDATION_ERROR' &&
      count < 2,
  });
