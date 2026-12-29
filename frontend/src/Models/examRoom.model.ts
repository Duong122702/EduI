// Khớp với schemas/exam_room của backend (camelCase).

export type RoomStatus = 'scheduled' | 'ongoing' | 'ended' | 'closed';

export type ResultVisibility = 'never' | 'after_submit' | 'after_end';

export interface AntiCheatSettings {
  detectTabSwitch: boolean;
  maxViolations: number;
  autoSubmitOnExceed: boolean;
}

export interface RoomSettings {
  numPapers: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  maxAttempts: number;
  /** Sau giờ bắt đầu bao nhiêu phút thì không cho vào; null = tới hết giờ. */
  lateJoinMinutes: number | null;
  showScore: ResultVisibility;
  showAnswers: ResultVisibility;
  antiCheat: AntiCheatSettings;
}

export interface ExamRoom {
  id: string;
  examId: string;
  examTitle: string;
  subject: string;
  duration: number;
  name: string;
  roomCode: string;
  /** Chỉ API của giáo viên chủ phòng mới trả về. */
  password: string | null;
  startTime: string;
  endTime: string;
  closedAt: string | null;
  createdAt: string | null;
  status: RoomStatus;
  settings: RoomSettings;
  paperCount: number;
  participantCount: number;
  submittedCount: number;
}

export interface PaperSummary {
  id: string;
  paperCode: string;
  questionCount: number;
}

export interface ExamRoomDetail extends ExamRoom {
  papers: PaperSummary[];
}

export interface CreateRoomPayload {
  examId: string;
  name: string;
  /** ISO 8601 có múi giờ. */
  startTime: string;
  endTime: string;
  password: string | null;
  settings: RoomSettings;
}

export interface ExamRoomList {
  rooms: ExamRoom[];
  total: number;
}

export interface RoomListParams {
  page?: number;
  pageSize?: number;
  examId?: string;
  status?: RoomStatus;
  /** Tên phòng hoặc mã phòng. */
  search?: string;
}

/** Sửa phòng: chỉ gửi trường đã đổi. `settings` là bộ cấu hình đầy đủ. */
export interface UpdateRoomPayload {
  name?: string;
  startTime?: string;
  endTime?: string;
  /** null = bỏ mật khẩu. */
  password?: string | null;
  settings?: RoomSettings;
}

/** Một bài làm trong bảng điểm của phòng. */
export interface RoomSubmission {
  id: string;
  studentId: string;
  studentName: string | null;
  studentEmail: string;
  /** Lượt thứ mấy của học sinh này (1, 2, ...). */
  attempt: number;
  paperCode: string;
  status: 'doing' | 'submitted' | 'graded';
  startedAt: string;
  submittedAt: string | null;
  answeredCount: number;
  correctCount: number;
  /** null khi bài chưa nộp / chưa chấm. */
  score: number | null;
  /** Số lần rời trang làm bài và thời điểm từng lần. */
  violationCount: number;
  violationTimes: string[];
  /** Bài bị nộp tự động vì rời trang quá số lần. */
  autoSubmitted: boolean;
}

export interface ScoreStats {
  gradedCount: number;
  average: number | null;
  highest: number | null;
  lowest: number | null;
}

export interface RoomSubmissions {
  maxScore: number;
  questionCount: number;
  stats: ScoreStats;
  submissions: RoomSubmission[];
}
