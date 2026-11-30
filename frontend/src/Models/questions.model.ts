// Khớp với QuestionResponse của backend (API trả về camelCase).
export interface QuestionOption {
  content?: string;
  imageUrl?: string | null;
}

export interface Question {
  id: string;
  sourceLabel?: string | null;
  content: string;
  questionType: 'Trắc nghiệm' | 'Đúng/Sai' | 'Trả lời ngắn' | string;
  imageUrl?: string | null;
  options?: Record<string, QuestionOption> | null;
  correctAnswer: string;
  explanation?: string | null;
  scoreWeight: number;
  topic?: string | null;
  level?: 'Nhận biết' | 'Thông hiểu' | 'Vận dụng' | 'Vận dụng cao' | string | null;
  subject: string;
  parentId?: string | null;
  /** Đoạn văn chung cho nhiều câu: không có đáp án, không tính điểm. */
  isPassage?: boolean;
}
