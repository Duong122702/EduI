/**
 * Lấy thông báo lỗi backend gửi về từ lỗi mà axiosClient reject.
 * Interceptor reject bằng body phản hồi: backend trả `{ error: { code, message } }`,
 * kiểu CustomApiError lại khai báo phẳng `{ code, message }` -> đọc được cả hai.
 * Lỗi kiểm tra dữ liệu (422) chỉ có câu tiếng Anh chung chung nên bỏ qua.
 */
export function apiErrorMessage(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const body = error as {
    code?: string;
    message?: string;
    error?: { code?: string; message?: string };
  };
  const detail = body.error ?? body;
  if (detail.code === 'VALIDATION_ERROR') return undefined;
  // Error thường (mất mạng...) có message tiếng Anh của axios, không có code.
  return detail.code ? detail.message : undefined;
}
