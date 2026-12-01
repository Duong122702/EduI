import type { Question } from './questions.model';

// Khớp với DataResponse của backend (camelCase).
export interface Exam {
  id: string;
  title: string;
  description: string | null;
  duration: number;
  createdBy: string;
  createdAt: string;
  status: 'Chốt đề' | 'Bản nháp' | string;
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
  /** Phòng thi đang dùng đề; có phòng thì không được gỡ câu. */
  roomCodes: string[];
  questions: ExamQuestion[];
}
