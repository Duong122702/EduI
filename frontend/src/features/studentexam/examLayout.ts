import type { ExamQuestion } from '@/Models/studentExam.model';
import {
  OPTION_KEYS,
  QUESTION_TYPE,
  isShortAnswer,
  isTrueFalse,
  parseTrueFalseAnswer,
} from '@/utils/questionAnswer';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

const SECTION_HINT: Record<string, string> = {
  [QUESTION_TYPE.MULTIPLE_CHOICE]: 'Mỗi câu chọn một phương án.',
  [QUESTION_TYPE.TRUE_FALSE]: 'Mỗi ý chọn Đúng hoặc Sai.',
  [QUESTION_TYPE.SHORT_ANSWER]: 'Điền đáp án vào ô trả lời.',
};

export interface ExamSection<T extends ExamQuestion = ExamQuestion> {
  key: string;
  title: string;
  hint?: string;
  /** Câu và đoạn văn chung theo đúng thứ tự trên mã đề. */
  items: T[];
  /** Chỉ các câu có số (dùng cho phiếu trả lời). */
  questions: T[];
}

/**
 * Chia đề thành các phần theo loại câu (mã đề đã giữ các câu cùng loại liền
 * nhau). Đoạn văn chung mang loại của các câu con nên nằm cùng phần với chúng.
 */
export function buildSections<T extends ExamQuestion>(
  questions: T[]
): ExamSection<T>[] {
  const sections: ExamSection<T>[] = [];
  for (const question of questions) {
    let current = sections.at(-1);
    if (!current || current.key !== question.questionType) {
      const roman = ROMAN[sections.length] ?? String(sections.length + 1);
      current = {
        key: question.questionType,
        title: `Phần ${roman}. ${question.questionType}`,
        hint: SECTION_HINT[question.questionType],
        items: [],
        questions: [],
      };
      sections.push(current);
    }
    current.items.push(question);
    if (!question.isPassage) current.questions.push(question);
  }
  return sections;
}

/** "câu 3" hoặc "các câu 3–5": các câu con của một đoạn văn chung. */
export function passageScope(
  passage: ExamQuestion,
  questions: ExamQuestion[]
): string | null {
  const numbers = questions
    .filter((q) => q.parentId === passage.id && q.number !== null)
    .map((q) => q.number as number);
  if (!numbers.length) return null;
  const first = Math.min(...numbers);
  const last = Math.max(...numbers);
  return first === last ? `câu ${first}` : `các câu ${first}–${last}`;
}

export type AnswerProgress = 'empty' | 'partial' | 'done';

/** Đúng/Sai phải chọn đủ các ý mới tính là đã làm xong. */
export function answerProgress(
  question: ExamQuestion,
  answer: string | undefined
): AnswerProgress {
  if (!answer?.trim()) return 'empty';
  if (!isTrueFalse(question.questionType)) return 'done';
  const statements = question.options
    ? Object.keys(question.options)
    : [...OPTION_KEYS];
  const chosen = parseTrueFalseAnswer(answer);
  const count = statements.filter(
    (key) => chosen[key as keyof typeof chosen] !== undefined
  ).length;
  if (count === 0) return 'empty';
  return count >= statements.length ? 'done' : 'partial';
}

export function countAnswered(
  questions: ExamQuestion[],
  answers: Record<string, string>
) {
  let done = 0;
  let partial = 0;
  for (const q of questions) {
    if (q.isPassage) continue;
    const progress = answerProgress(q, answers[q.id]);
    if (progress === 'done') done += 1;
    else if (progress === 'partial') partial += 1;
  }
  return { done, partial };
}

export const SHORT_ANSWER_MAX = 50;
export { isShortAnswer, isTrueFalse };
