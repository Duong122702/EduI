import type { StudentAntiCheat } from '@/Models/studentExam.model';

/** Luật rời trang, nói theo cách học sinh hiểu ngay. */
export function leaveRuleText(rules: StudentAntiCheat) {
  return rules.autoSubmitOnExceed
    ? `Rời trang quá ${rules.maxViolations} lần, bài sẽ tự động được nộp.`
    : 'Giáo viên sẽ thấy số lần bạn rời trang.';
}
