// Khớp với schemas/student_exam của backend (camelCase).
// Phía học sinh: không có mật khẩu phòng. Đáp án, lời giải và điểm chỉ có
// sau khi nộp và khi cấu hình phòng cho phép.
import type { ResultVisibility, RoomStatus } from './examRoom.model';

export type SubmissionStatus = 'doing' | 'submitted' | 'graded';

/** Luật rời trang của phòng; null khi phòng không ghi nhận. */
export interface StudentAntiCheat {
  maxViolations: number;
  autoSubmitOnExceed: boolean;
}

export type ViolationType = 'tab_hidden' | 'window_blur';

export interface ViolationResult {
  violationCount: number;
  maxViolations: number;
  /** Lần này vượt quá số lần cho phép: bài đã bị nộp. */
  autoSubmitted: boolean;
  status: SubmissionStatus;
}

export interface RoomLookup {
  roomCode: string;
  name: string;
  examTitle: string;
  subject: string;
  duration: number;
  questionCount: number;
  startTime: string;
  endTime: string;
  /** Sau thời điểm này không vào phòng được nữa. */
  joinDeadline: string;
  status: RoomStatus;
  requiresPassword: boolean;
  maxAttempts: number;
  attemptsUsed: number;
  /** Bài đang làm dở: vào lại không cần mật khẩu. */
  activeSubmissionId: string | null;
  /** Bài nộp gần nhất: để xem lại kết quả. */
  lastSubmissionId: string | null;
  antiCheat: StudentAntiCheat | null;
  serverTime: string;
}

export interface JoinRoomResult {
  submissionId: string;
  resumed: boolean;
}

export interface ExamOption {
  content: string;
  imageUrl: string | null;
}

export interface ExamQuestion {
  id: string;
  /** Số câu trên mã đề; đoạn văn chung không có số. */
  number: number | null;
  isPassage: boolean;
  parentId: string | null;
  questionType: string;
  content: string;
  imageUrl: string | null;
  /** Theo thứ tự hiển thị của mã đề; null với trả lời ngắn / đoạn văn. */
  options: Record<string, ExamOption> | null;
}

/** Câu hỏi khi xem lại bài (đáp án đã công bố). Nhãn theo mã đề. */
export interface ReviewQuestion extends ExamQuestion {
  answer: string | null;
  correctAnswer: string | null;
  explanation: string | null;
  isCorrect: boolean | null;
  /** Đúng/Sai: số ý đúng / tổng số ý. */
  correctParts: number | null;
  totalParts: number | null;
  /** null khi giáo viên không công bố điểm. */
  score: number | null;
  maxScore: number | null;
}

export interface SubmissionResult {
  score: number;
  maxScore: number;
  correctCount: number;
}

export interface Submission {
  id: string;
  status: SubmissionStatus;
  roomName: string;
  roomCode: string;
  examTitle: string;
  subject: string;
  duration: number;
  paperCode: string;
  startedAt: string;
  /** Hạn nộp do server tính. */
  deadline: string;
  submittedAt: string | null;
  serverTime: string;
  questionCount: number;
  answeredCount: number;
  /** Chỉ có khi bài đang làm. */
  questions: ExamQuestion[];
  /** questionId -> câu trả lời theo nhãn hiển thị. */
  answers: Record<string, string>;
  scoreVisibility: ResultVisibility;
  answersVisibility: ResultVisibility;
  roomEndTime: string | null;
  /** null: chưa chấm xong hoặc chưa được xem điểm. */
  result: SubmissionResult | null;
  /** Rỗng: chưa được xem đáp án. */
  review: ReviewQuestion[];
  antiCheat: StudentAntiCheat | null;
  violationCount: number;
  /** Bài bị nộp tự động vì rời trang quá số lần. */
  autoSubmitted: boolean;
}

export interface AnswerItem {
  questionId: string;
  /** null = bỏ câu trả lời. */
  answer: string | null;
}

export interface SaveAnswersResult {
  savedAt: string;
  deadline: string;
  answeredCount: number;
}
