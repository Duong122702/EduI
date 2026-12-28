// Khớp với schemas/student_exam của backend (camelCase).
// Phía học sinh: không có mật khẩu phòng, đáp án đúng hay lời giải.
import type { RoomStatus } from './examRoom.model';

export type SubmissionStatus = 'doing' | 'submitted' | 'graded';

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
