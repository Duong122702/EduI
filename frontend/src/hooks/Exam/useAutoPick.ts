import { autoPickApi, type AutoPickPayload } from '@/api/exam/autoPick.api';
import { useMutation } from '@tanstack/react-query';

// Chỉ gợi ý bộ câu, không ghi gì vào DB nên không cần làm mới cache nào.
export const useAutoPick = () =>
  useMutation({
    mutationFn: (payload: AutoPickPayload) =>
      autoPickApi(payload).then((res) => res.data.data),
  });
