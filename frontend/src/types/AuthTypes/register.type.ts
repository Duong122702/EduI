export interface RegisterProps {
  currentTab: string | number;
  /** Chuyển sang tab đăng nhập sau khi đăng ký thành công. */
  onGoToLogin?: () => void;
}
