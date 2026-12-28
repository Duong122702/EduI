import type {
  ExamRoom,
  ResultVisibility,
  RoomSettings,
  RoomStatus,
} from '@/Models/examRoom.model';
import { formatDateTime, formatSpan, minutesBetween } from '@/utils/dateTime';

export const ROOM_STATUS_LABEL: Record<RoomStatus, string> = {
  scheduled: 'Sắp diễn ra',
  ongoing: 'Đang thi',
  ended: 'Đã kết thúc',
  closed: 'Đã đóng',
};

export const VISIBILITY_TEXT: Record<ResultVisibility, string> = {
  never: 'không hiện',
  after_submit: 'ngay khi nộp bài',
  after_end: 'sau khi phòng kết thúc',
};

type RoomTimes = Pick<ExamRoom, 'startTime' | 'endTime' | 'closedAt'>;

/**
 * Trạng thái phòng theo giờ máy, khớp exam_room_service.room_status của backend.
 * Dùng thay cho `room.status` để trang đang mở tự chuyển trạng thái đúng lúc,
 * không phải chờ tải lại.
 */
export function liveRoomStatus(room: RoomTimes, now: Date): RoomStatus {
  if (room.closedAt) return 'closed';
  if (now < new Date(room.startTime)) return 'scheduled';
  if (now < new Date(room.endTime)) return 'ongoing';
  return 'ended';
}

/** VD: "Bắt đầu sau 2 giờ", "Còn 25 phút"; phòng đã xong thì null. */
export function roomCountdown(room: RoomTimes, now: Date): string | null {
  switch (liveRoomStatus(room, now)) {
    case 'scheduled':
      return `Bắt đầu sau ${formatSpan(minutesBetween(now, new Date(room.startTime)))}`;
    case 'ongoing':
      return `Còn ${formatSpan(minutesBetween(now, new Date(room.endTime)))}`;
    default:
      return null;
  }
}

/** VD: "Trộn thứ tự câu và đáp án." */
export function shuffleText(settings: RoomSettings): string {
  const parts = [
    settings.shuffleQuestions && 'thứ tự câu',
    settings.shuffleOptions && 'đáp án',
  ].filter(Boolean);
  return parts.length ? `Trộn ${parts.join(' và ')}.` : 'Không trộn đề.';
}

/** Link học sinh mở để vào phòng (chưa đăng nhập thì đăng nhập xong quay lại). */
export function roomJoinUrl(roomCode: string): string {
  return `${window.location.origin}/dashboard/join/${roomCode}`;
}

/** Thông tin giáo viên dán vào nhóm lớp. */
export function roomShareText(
  room: Pick<
    ExamRoom,
    'name' | 'roomCode' | 'password' | 'startTime' | 'endTime' | 'duration'
  >
): string {
  return [
    `Phòng thi: ${room.name}`,
    `Mã phòng: ${room.roomCode}`,
    room.password ? `Mật khẩu: ${room.password}` : null,
    `Vào thi: ${roomJoinUrl(room.roomCode)}`,
    `Thời gian: ${formatDateTime(room.startTime)} đến ${formatDateTime(room.endTime)}`,
    `Thời gian làm bài: ${room.duration} phút`,
  ]
    .filter(Boolean)
    .join('\n');
}

/** Nhóm trường của form phòng có thể bị khoá. */
export type RoomLockKey =
  | 'start'
  | 'end'
  | 'password'
  | 'papers'
  | 'lateJoin'
  | 'rules';
export type RoomLocks = Partial<Record<RoomLockKey, true>>;

/**
 * Phần nào của phòng không sửa được theo trạng thái, khớp
 * exam_room_service.plan_room_update của backend. Tên, xem điểm và xem đáp án
 * luôn sửa được; phòng đang thi chỉ kéo dài được giờ kết thúc.
 */
export function roomLocks(status: RoomStatus): RoomLocks {
  switch (status) {
    case 'scheduled':
      return {};
    case 'ongoing':
      return { start: true, papers: true, rules: true };
    default:
      return {
        start: true,
        end: true,
        password: true,
        papers: true,
        lateJoin: true,
        rules: true,
      };
  }
}

/** Phòng chưa xong thì còn đóng được. */
export const canCloseRoom = (status: RoomStatus) =>
  status === 'scheduled' || status === 'ongoing';

/** Xoá được khi không đang thi và chưa có học sinh nào vào. */
export const canDeleteRoom = (
  status: RoomStatus,
  room: Pick<ExamRoom, 'participantCount'>
) => status !== 'ongoing' && room.participantCount === 0;
