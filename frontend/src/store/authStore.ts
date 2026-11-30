import { create } from 'zustand';
import type { User } from '../Models/user.model';
import { persist } from 'zustand/middleware';
import { logoutApi } from '../api/auth/logout.api';

export type UserRole = 'student' | 'teacher';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  role: UserRole | null;
  loginSuccess: (accessToken: string, user: User) => void;
  /** Đăng xuất chủ động: gọi API thu hồi phiên rồi xoá state */
  logout: () => void;
  /** Chỉ xoá state phía client, KHÔNG gọi API (dùng khi phiên đã hỏng) */
  clearAuth: () => void;
}

const emptyAuth = {
  user: null,
  accessToken: null,
  role: null,
  isAuthenticated: false,
};

export const useAuthStore = create<AuthState>()(
  persist(
    // Thêm type cho (set) để tránh lỗi TypeScript
    (set) => ({
      user: null,
      accessToken: null,
      role: null,
      isAuthenticated: false,
      loginSuccess: (accessToken, user) =>
        set({ accessToken, user, role: user.role, isAuthenticated: true }),
      logout: () => {
        logoutApi().catch(() => {});
        set(emptyAuth);
      },
      clearAuth: () => set(emptyAuth),
    }),
    {
      name: 'auth-storage', // Tên key trong localStorage
      // Chỉ lưu những trường cần thiết (tùy chọn)
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        isAuthenticated: state.isAuthenticated,
        role: state.role,
      }),
    }
  )
);
