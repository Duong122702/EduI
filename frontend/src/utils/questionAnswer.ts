// Tiện ích dùng chung cho đáp án câu hỏi.
// Câu Đúng/Sai lưu đáp án dạng "A_TRUE,B_FALSE,C_TRUE,D_FALSE" (giống backend).

export const QUESTION_TYPE = {
  MULTIPLE_CHOICE: 'Trắc nghiệm',
  TRUE_FALSE: 'Đúng/Sai',
  SHORT_ANSWER: 'Trả lời ngắn',
} as const;

export const QUESTION_TYPE_LIST = [
  QUESTION_TYPE.MULTIPLE_CHOICE,
  QUESTION_TYPE.TRUE_FALSE,
  QUESTION_TYPE.SHORT_ANSWER,
];

export const OPTION_KEYS = ['A', 'B', 'C', 'D'] as const;
export type OptionKey = (typeof OPTION_KEYS)[number];

/** Nhãn hiển thị các ý của câu Đúng/Sai: A -> a), B -> b)... */
export const STATEMENT_LABEL: Record<OptionKey, string> = {
  A: 'a',
  B: 'b',
  C: 'c',
  D: 'd',
};

export type TrueFalseAnswer = Partial<Record<OptionKey, boolean>>;

export const isTrueFalse = (type?: string | null) =>
  type === QUESTION_TYPE.TRUE_FALSE;

export const isShortAnswer = (type?: string | null) =>
  type === QUESTION_TYPE.SHORT_ANSWER;

export function parseTrueFalseAnswer(raw?: string | null): TrueFalseAnswer {
  const result: TrueFalseAnswer = {};
  if (!raw) return result;
  for (const match of raw.matchAll(/([A-D])_(TRUE|FALSE)/gi)) {
    result[match[1].toUpperCase() as OptionKey] =
      match[2].toUpperCase() === 'TRUE';
  }
  return result;
}

export function serializeTrueFalseAnswer(answer: TrueFalseAnswer): string {
  return OPTION_KEYS.filter((k) => answer[k] !== undefined)
    .map((k) => `${k}_${answer[k] ? 'TRUE' : 'FALSE'}`)
    .join(',');
}

export function isTrueFalseAnswerComplete(raw?: string | null): boolean {
  const parsed = parseTrueFalseAnswer(raw);
  return OPTION_KEYS.every((k) => parsed[k] !== undefined);
}

/** Câu (không phải đoạn văn chung) chưa có đủ đáp án theo đúng dạng của nó. */
export function isAnswerMissing(q: {
  isPassage?: boolean | null;
  questionType: string;
  correctAnswer?: string | null;
}): boolean {
  if (q.isPassage) return false;
  return isTrueFalse(q.questionType)
    ? !isTrueFalseAnswerComplete(q.correctAnswer)
    : !q.correctAnswer?.trim();
}
