import { EyeOff, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { StudentAntiCheat } from '@/Models/studentExam.model';
import { cn } from '@/lib/utils';
import { leaveRuleText } from '../leaveRules';

/** Dòng nhắc luật rời trang ở đầu đề thi. */
export function LeaveRuleNotice({ rules }: { rules: StudentAntiCheat }) {
  return (
    <p className="border-ink/15 text-graphite/80 flex items-start gap-2.5 rounded-2xl border bg-white px-4 py-3 text-sm">
      <ShieldAlert
        className="text-ink mt-0.5 size-4 shrink-0"
        aria-hidden="true"
      />
      <span>
        Phòng thi ghi nhận khi bạn rời khỏi trang làm bài (chuyển tab, thu nhỏ
        cửa sổ, mở ứng dụng khác). {leaveRuleText(rules)}
      </span>
    </p>
  );
}

/** Số lần đã rời trang, trên thanh đầu trang. */
export function LeaveCounter({
  rules,
  count,
}: {
  rules: StudentAntiCheat;
  count: number;
}) {
  if (count === 0) return null;
  const last = rules.autoSubmitOnExceed && count >= rules.maxViolations;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums',
        last ? 'bg-pen text-white' : 'bg-pen/10 text-pen'
      )}
      title="Số lần rời trang làm bài"
    >
      <EyeOff className="size-3.5" aria-hidden="true" />
      <span className="sr-only">Đã rời trang </span>
      {rules.autoSubmitOnExceed ? `${count}/${rules.maxViolations}` : count}
      <span className="sr-only"> lần</span>
    </span>
  );
}

/** Cảnh báo khi học sinh quay lại sau khi rời trang. */
export function LeaveWarningDialog({
  rules,
  count,
  onClose,
}: {
  rules: StudentAntiCheat;
  /** null: không hiện. */
  count: number | null;
  onClose: () => void;
}) {
  const remaining = count === null ? 0 : rules.maxViolations - count;
  return (
    <Dialog open={count !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className="font-display">
        <DialogHeader>
          <DialogTitle className="text-graphite flex items-center gap-2 text-lg font-semibold">
            <ShieldAlert className="text-pen size-5" aria-hidden="true" />
            Bạn vừa rời khỏi trang làm bài
          </DialogTitle>
          <DialogDescription className="text-graphite/75 leading-relaxed">
            Hệ thống đã ghi nhận lần thứ {count}.{' '}
            {!rules.autoSubmitOnExceed
              ? 'Giáo viên sẽ thấy số lần bạn rời trang.'
              : remaining > 0
                ? `Bạn còn được rời trang ${remaining} lần nữa, lần thứ ${
                    rules.maxViolations + 1
                  } bài sẽ tự động được nộp.`
                : 'Nếu rời trang thêm một lần nữa, bài sẽ tự động được nộp.'}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="dark" onClick={onClose} autoFocus>
            Tiếp tục làm bài
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
