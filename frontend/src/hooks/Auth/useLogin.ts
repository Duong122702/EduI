import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '../../store/authStore';
import { loginAndFetchUserApi } from './useAuth';
import { useLocation, useNavigate } from 'react-router-dom';
import { redirectTarget } from '../../utils/authRedirect';
import type { CustomApiError } from '../../types/exception.type';
import type { LoginPayload } from '../../schemas/payload/loginPayload.type';

export const useLogin = () => {
  const loginSuccess = useAuthStore((state) => state.loginSuccess);
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  return useMutation<
    Awaited<ReturnType<typeof loginAndFetchUserApi>>,
    CustomApiError,
    LoginPayload
  >({
    mutationFn: loginAndFetchUserApi,
    onSuccess: (data, payload) => {
      // Bỏ dữ liệu đã cache của phiên trước (có thể là tài khoản khác)
      queryClient.clear();
      queryClient.setQueryData(['auth', 'me'], data.user.data);
      // Cập nhật cả accessToken và object User (đã có đủ id, role từ api /me) vào Zustand
      loginSuccess(
        data.access_token,
        data.user.data,
        payload.isKeepLogin ?? false
      );
      navigate(redirectTarget(location.state), { replace: true });
    },
  });
};
