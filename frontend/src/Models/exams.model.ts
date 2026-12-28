import type { Question } from './questions.model';

/** Vòng đời của đề. Chỉ đề 'published' (đã chốt) mới tạo được phòng thi. */
export type ExamStatus = 'draft' | 'published' | 'archived';

// Khớp với DataResponse của backend (camelCase).
export interface Exam {
  id: string;
  title: string;
  description: string | null;
  duration: number;
  createdBy: string;
  createdAt: string;
  status: ExamStatus;
  subject: string;
  roomCodes: (string | null)[];
  /** Số câu hỏi thật trong đề (không tính đoạn văn chung). */
  questionCount: number;
}

export interface ExamQuestion extends Question {
  orderIndex: number;
}

export interface ExamQuestions {
  examId: string;
  title: string;
  subject: string;
  /** Phòng thi đã dùng đề; có phòng thì câu hỏi của đề bị khoá. */
  roomCodes: string[];
  questions: ExamQuestion[];
}
