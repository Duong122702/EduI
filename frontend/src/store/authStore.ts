import { create } from 'zustand';
import type { User } from '../Models/user.model';
import {
  createJSONStorage,
  persist,
  type StateStorage,
} from 'zustand/middleware';
import { logoutApi } from '../api/auth/logout.api';

export type UserRole = 'student' | 'teacher';

interface AuthState {
  user: User | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  role: UserRole | null;
  /** Có chọn "Ghi nhớ đăng nhập trong 30 ngày" hay không */
  keepLogin: boolean;
  loginSuccess: (accessToken: string, user: User, keepLogin: boolean) => void;
  setUser: (user: User) => void;
  /** Đăng xuất chủ động: gọi API thu hồi phiên rồi xoá state */
  logout: () => void;
  /** Chỉ xoá state phía client, KHÔNG gọi API (dùng khi phiên đã hỏng) */
  clearAuth: () => void;
}

const STORAGE_KEY = 'auth-storage';

const emptyAuth = {
  user: null,
  accessToken: null,
  role: null,
  isAuthenticated: false,
  keepLogin: false,
};

/**
 * Ghi nhớ 30 ngày -> localStorage (còn sau khi đóng trình duyệt, khớp với
 * cookie refresh_token 30 ngày của server).
 * Không ghi nhớ -> sessionStorage (mất khi đóng tab, vì server không cấp
 * refresh_token nên phiên cũng không thể gia hạn).
 */
const authStorage: StateStorage = {
  getItem: (name) => localStorage.getItem(name) ?? sessionStorage.getItem(name),
  setItem: (name, value) => {
    const keepLogin = Boolean(JSON.parse(value)?.state?.keepLogin);
    const [target, other] = keepLogin
      ? [localStorage, sessionStorage]
      : [sessionStorage, localStorage];
    target.setItem(name, value);
    other.removeItem(name);
  },
  removeItem: (name) => {
    localStorage.removeItem(name);
    sessionStorage.removeItem(name);
  },
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      ...emptyAuth,
      loginSuccess: (accessToken, user, keepLogin) =>
        set({
          accessToken,
          user,
          role: user.role,
          isAuthenticated: true,
          keepLogin,
        }),
      setUser: (user) => set({ user, role: user.role }),
      logout: () => {
        logoutApi().catch(() => {});
        set(emptyAuth);
      },
      clearAuth: () => set(emptyAuth),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => authStorage),
      // v0 (chưa có keepLogin) luôn nằm trong localStorage: coi là phiên ghi nhớ,
      // useSessionCheck sẽ dọn nếu thực ra phiên đã hết hạn.
      version: 1,
      migrate: (persisted, version) => {
        const state = persisted as Partial<AuthState>;
        return version === 0
          ? { ...state, keepLogin: Boolean(state.isAuthenticated) }
          : state;
      },
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        isAuthenticated: state.isAuthenticated,
        role: state.role,
        keepLogin: state.keepLogin,
      }),
    }
  )
);
