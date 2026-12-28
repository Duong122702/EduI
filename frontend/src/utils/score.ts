/** Điểm kiểu Việt Nam: dấu phẩy thập phân, tối đa 2 chữ số ("7,25", "10"). */
export const formatScore = (value: number) =>
  value.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
