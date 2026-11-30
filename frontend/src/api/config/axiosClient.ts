import axios, { type AxiosError } from 'axios';
import { useAuthStore } from '../../store/authStore';
import { refreshTokenApi } from '../auth/refresh.api';
import type { CustomApiError } from '../../types/exception.type';

// 1. Khởi tạo Axios Instance
const axiosClient = axios.create({
  baseURL:
    import.meta.env.VITE_API_URL || 'https://api.your-exam-domain.com/v1',
  headers: {
    'Content-Type': 'application/json',
  },
  // Bắt buộc để trình duyệt lưu/gửi cookie refresh_token (httpOnly) khi gọi cross-origin
  withCredentials: true,
});

// 2. Request Interceptor: Tự động gắn Access Token nếu chưa có
axiosClient.interceptors.request.use(
  (config) => {
    const accessToken = useAuthStore.getState().accessToken;

    // Chỉ gán token nếu Zustand có token VÀ request chưa tự cài Authorization
    if (accessToken && config.headers && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// 3. Response Interceptor: Xử lý Silent Refresh & Bắt lỗi tập trung
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (reason?: any) => void;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else if (token) {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

axiosClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<CustomApiError>) => {
    const apiError = error.response?.data;
    const originalRequest = error.config;

    if (!originalRequest) {
      return Promise.reject(apiError || error);
    }

    // Xử lý khi gặp lỗi 401 (Unauthorized)
    if (error.response?.status === 401 && !(originalRequest as any)._retry) {
      const url = originalRequest.url ?? '';

      // 401 của login = sai mật khẩu -> chỉ trả lỗi cho form, không đụng tới phiên
      if (url.includes('auth/login')) {
        return Promise.reject(apiError || error);
      }

      // 401 của refresh/logout -> phiên đã hỏng: chỉ xoá state local.
      // KHÔNG gọi logout() (sẽ gọi lại /auth/logout -> 401 -> refresh -> vòng lặp vô hạn)
      if (url.includes('auth/refresh') || url.includes('auth/logout')) {
        useAuthStore.getState().clearAuth();
        return Promise.reject(apiError || error);
      }

      // Hàng đợi cho các request đến sau trong lúc đang Refresh
      if (isRefreshing) {
        return new Promise<string>((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers = originalRequest.headers || {};
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return axiosClient(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      (originalRequest as any)._retry = true;
      isRefreshing = true;

      try {
        const res = await refreshTokenApi();
        const newAccessToken = res.data.data;

        useAuthStore.setState((state) => ({
          ...state,
          accessToken: newAccessToken,
          isAuthenticated: true,
        }));

        processQueue(null, newAccessToken);
        isRefreshing = false;

        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return axiosClient(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        isRefreshing = false;
        useAuthStore.getState().clearAuth();
        return Promise.reject(refreshError);
      }
    }

    // Trả về object CustomApiError chuẩn cho các component/query
    return Promise.reject(apiError || error);
  }
);

export default axiosClient;
