import { NUMBER_OF_QUESTIONS_BY_SUBJECT } from '@/constants/examConfig';
import { QUESTION_TYPE, QUESTION_TYPE_LIST } from '@/utils/questionAnswer';

type QuestionTypeValue = (typeof QUESTION_TYPE_LIST)[number];

export interface ExamPart {
  type: QuestionTypeValue;
  /** Số La Mã của phần trong đề: I, II, III. */
  numeral: string;
  name: string;
  limit: number;
}

export const PART_NAMES: Record<QuestionTypeValue, string> = {
  [QUESTION_TYPE.MULTIPLE_CHOICE]: 'Trắc nghiệm nhiều lựa chọn',
  [QUESTION_TYPE.TRUE_FALSE]: 'Trắc nghiệm đúng sai',
  [QUESTION_TYPE.SHORT_ANSWER]: 'Trả lời ngắn',
};

const NUMERALS = ['I', 'II', 'III'];

const TYPE_ALIASES: Record<string, QuestionTypeValue> = {
  'trắc nghiệm': QUESTION_TYPE.MULTIPLE_CHOICE,
  'multiple-choice': QUESTION_TYPE.MULTIPLE_CHOICE,
  'đúng/sai': QUESTION_TYPE.TRUE_FALSE,
  'đúng sai': QUESTION_TYPE.TRUE_FALSE,
  'true-false': QUESTION_TYPE.TRUE_FALSE,
  'trả lời ngắn': QUESTION_TYPE.SHORT_ANSWER,
  'câu hỏi ngắn': QUESTION_TYPE.SHORT_ANSWER,
  'short-answer': QUESTION_TYPE.SHORT_ANSWER,
};

/** Đưa tên dạng câu (kể cả tên AI trả về khi đọc PDF) về một trong 3 dạng chuẩn. */
export const normalizeQuestionType = (raw: string | null | undefined) =>
  TYPE_ALIASES[raw?.normalize('NFC').trim().toLowerCase() ?? ''] ?? null;

const rulesOf = (subject: string | null | undefined) => {
  const key = Object.keys(NUMBER_OF_QUESTIONS_BY_SUBJECT).find(
    (k) => k.toLowerCase() === subject?.trim().toLowerCase()
  );
  return key ? NUMBER_OF_QUESTIONS_BY_SUBJECT[key] : null;
};

/**
 * Các phần của đề theo cấu trúc đề tốt nghiệp THPT của môn, đúng thứ tự trong
 * đề thật. Môn không có trong cấu trúc -> mảng rỗng.
 */
export const examParts = (subject: string | null | undefined): ExamPart[] => {
  const rules = rulesOf(subject);
  if (!rules) return [];
  return QUESTION_TYPE_LIST.filter((type) => rules[type]).map((type, i) => ({
    type,
    numeral: NUMERALS[i],
    name: PART_NAMES[type],
    limit: rules[type],
  }));
};

/**
 * Tổng số câu tối đa của một đề theo cấu trúc đề tốt nghiệp THPT của môn
 * (cộng các phần Trắc nghiệm, Đúng/Sai, Trả lời ngắn). Không biết môn -> null.
 */
export const examStructureTotal = (subject: string | null | undefined) => {
  const parts = examParts(subject);
  return parts.length ? parts.reduce((sum, p) => sum + p.limit, 0) : null;
};
