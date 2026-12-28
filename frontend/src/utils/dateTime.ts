const pad = (n: number) => String(n).padStart(2, '0');

/** Giá trị cho <input type="datetime-local"> theo giờ máy: "YYYY-MM-DDTHH:mm". */
export function toLocalInputValue(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Đọc giá trị datetime-local (giờ máy); chuỗi rỗng / sai -> null. */
export function fromLocalInputValue(value: string): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export const addMinutes = (date: Date, minutes: number) =>
  new Date(date.getTime() + minutes * 60_000);

export const minutesBetween = (from: Date, to: Date) =>
  (to.getTime() - from.getTime()) / 60_000;

/** Mốc 15 phút kế tiếp, cách hiện tại ít nhất `minLeadMinutes` phút. */
export function nextQuarterHour(now = new Date(), minLeadMinutes = 5): Date {
  const date = addMinutes(now, minLeadMinutes);
  date.setSeconds(0, 0);
  const remainder = date.getMinutes() % 15;
  return remainder === 0 ? date : addMinutes(date, 15 - remainder);
}

/** VD: "08:00, 30/12/2026". */
export function formatDateTime(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  const time = date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const day = date.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  return `${time}, ${day}`;
}

/** VD: "50 phút", "1 giờ 15 phút". */
export function formatMinutes(total: number): string {
  const minutes = Math.round(total);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} phút`;
  return rest === 0 ? `${hours} giờ` : `${hours} giờ ${rest} phút`;
}

const formatTime = (date: Date) =>
  date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

/**
 * Khoảng giờ để hiện theo dòng. Cùng ngày: ["08:00 – 09:05, 30/12/2026"];
 * khác ngày: ["23:30, 30/12/2026", "đến 00:35, 31/12/2026"].
 */
export function timeRangeLines(start: string | Date, end: string | Date) {
  const from = typeof start === 'string' ? new Date(start) : start;
  const to = typeof end === 'string' ? new Date(end) : end;
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return [];
  if (from.toDateString() === to.toDateString()) {
    return [`${formatTime(from)} – ${formatDateTime(to)}`];
  }
  return [formatDateTime(from), `đến ${formatDateTime(to)}`];
}

/** Khoảng thời gian còn lại, làm tròn lên phút. VD: "25 phút", "2 ngày 3 giờ". */
export function formatSpan(totalMinutes: number): string {
  const minutes = Math.ceil(totalMinutes);
  if (minutes < 1) return 'dưới 1 phút';
  if (minutes < 24 * 60) return formatMinutes(minutes);
  const days = Math.floor(minutes / (24 * 60));
  const hours = Math.floor((minutes % (24 * 60)) / 60);
  return hours === 0 ? `${days} ngày` : `${days} ngày ${hours} giờ`;
}
