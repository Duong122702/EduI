import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { getProfile } from '../../api/auth/getMe.api';
import { useAuthStore } from '../../store/authStore';

/**
 * Xác thực lại phiên đã lưu ở trình duyệt, mỗi lần tải trang một lần.
 *
 * Access token hết hạn -> axiosClient tự gọi /auth/refresh bằng cookie 30 ngày.
 * Refresh cũng hỏng (hết hạn, đã đăng xuất ở nơi khác...) -> clearAuth() và
 * ProtectedRoute đưa người dùng về /auth thay vì để họ kẹt ở dashboard.
 */
export const useSessionCheck = (enabled: boolean) => {
  const setUser = useAuthStore((state) => state.setUser);

  const { data } = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => (await getProfile()).data.data,
    enabled,
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
  });

  // Đồng bộ thông tin mới nhất (tên, vai trò) từ server
  useEffect(() => {
    if (data) setUser(data);
  }, [data, setUser]);
};
