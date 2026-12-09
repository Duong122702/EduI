// Thang 4 mức độ nhận thức dùng để ráp ma trận đề.
// Đây là thang thứ bậc nên dùng một sắc độ (xanh mực), nhạt -> đậm theo độ khó.
// Mức nhạt nhất vẫn đạt tương phản >= 2:1 trên nền trắng.

export const QUESTION_LEVELS = [
  'Nhận biết',
  'Thông hiểu',
  'Vận dụng',
  'Vận dụng cao',
] as const;

export type QuestionLevel = (typeof QUESTION_LEVELS)[number];

export const LEVEL_SCALE: Record<QuestionLevel, { fill: string }> = {
  'Nhận biết': { fill: '#74bdb2' },
  'Thông hiểu': { fill: '#36998c' },
  'Vận dụng': { fill: '#14766b' },
  'Vận dụng cao': { fill: '#0b4f4a' },
};

export const levelIndex = (level?: string | null) =>
  QUESTION_LEVELS.indexOf(level as QuestionLevel);
