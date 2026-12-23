import { getTopics } from '@/api/question/getTopics.api';
import { useQuery } from '@tanstack/react-query';

// Khoá bắt đầu bằng 'questions' để danh sách tự làm mới sau khi thêm / sửa / xoá câu hỏi.
export const useTopics = (subject?: string, enabled = true) => {
  const query = useQuery({
    queryKey: ['questions', 'topics', subject ?? ''],
    queryFn: () => getTopics(subject),
    select: (res) => res.data.data,
    staleTime: 5 * 60 * 1000,
    enabled,
  });

  return { topics: query.data ?? [], isLoading: query.isLoading };
};
