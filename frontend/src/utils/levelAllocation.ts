import { QUESTION_LEVELS, type QuestionLevel } from '@/constants/levelScale';

export type LevelCounts = Record<QuestionLevel, number>;

/**
 * Chia số câu của từng phần cho các mức độ theo tỉ lệ % (tổng 100).
 * Phần lệch do làm tròn được dồn sang phần sau để tổng cả đề bám sát tỉ lệ.
 * Giống hệt allocate_levels ở backend (services/auto_pick_service.py) để
 * phần xem trước khớp với kết quả thật.
 */
export const allocateLevels = (
  partCounts: number[],
  ratios: Record<QuestionLevel, number>
): LevelCounts[] => {
  const total = QUESTION_LEVELS.reduce((s, l) => s + (ratios[l] || 0), 0);
  const levels = QUESTION_LEVELS.filter((l) => (ratios[l] || 0) > 0);
  const empty = () =>
    Object.fromEntries(QUESTION_LEVELS.map((l) => [l, 0])) as LevelCounts;
  if (total <= 0) return partCounts.map(empty);

  const carry = Object.fromEntries(levels.map((l) => [l, 0])) as LevelCounts;
  return partCounts.map((n) => {
    const exact = empty();
    const alloc = empty();
    for (const l of levels) {
      exact[l] = n * (ratios[l] / total) + carry[l];
      alloc[l] = Math.floor(Math.max(exact[l], 0));
    }
    const sum = () => levels.reduce((s, l) => s + alloc[l], 0);
    while (sum() < n) {
      const l = levels.reduce((a, b) =>
        exact[b] - alloc[b] > exact[a] - alloc[a] ? b : a
      );
      alloc[l] += 1;
    }
    while (sum() > n) {
      const l = levels
        .filter((lv) => alloc[lv] > 0)
        .reduce((a, b) => (exact[b] - alloc[b] < exact[a] - alloc[a] ? b : a));
      alloc[l] -= 1;
    }
    for (const l of levels) carry[l] = exact[l] - alloc[l];
    return alloc;
  });
};
