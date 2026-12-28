/** state của trang /auth: trang người dùng định mở trước khi bị yêu cầu đăng nhập. */
export interface AuthRedirectState {
  from?: string;
}

/** Trang cần quay lại sau khi đăng nhập; chỉ nhận đường dẫn nội bộ. */
export function redirectTarget(state: unknown): string {
  const from = (state as AuthRedirectState | null)?.from;
  return from && from.startsWith('/') && !from.startsWith('//')
    ? from
    : '/dashboard';
}
