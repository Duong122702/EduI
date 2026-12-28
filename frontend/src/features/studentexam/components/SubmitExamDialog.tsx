import { AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface SubmitExamDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  total: number;
  done: number;
  partial: number;
  isSubmitting: boolean;
  error: string | null;
  onConfirm: () => void;
}

export function SubmitExamDialog({
  open,
  onOpenChange,
  total,
  done,
  partial,
  isSubmitting,
  error,
  onConfirm,
}: SubmitExamDialogProps) {
  const empty = total - done - partial;
  const remaining = [
    empty > 0 ? `${empty} câu chưa làm` : null,
    partial > 0 ? `${partial} câu Đúng/Sai chưa chọn đủ ý` : null,
  ].filter(Boolean);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !isSubmitting && onOpenChange(next)}
    >
      <DialogContent showCloseButton={false} className="font-display">
        <DialogHeader>
          <DialogTitle className="text-graphite text-lg font-semibold">
            Nộp bài?
          </DialogTitle>
          <DialogDescription className="text-graphite/75 leading-relaxed">
            {remaining.length
              ? `Bạn còn ${remaining.join(' và ')}.`
              : `Bạn đã làm đủ ${total} câu.`}{' '}
            Nộp rồi thì không sửa được bài nữa.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p
            role="alert"
            className="border-pen/25 bg-pen/5 text-graphite flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm"
          >
            <AlertCircle className="text-pen mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            disabled={isSubmitting}
            onClick={() => onOpenChange(false)}
          >
            Làm tiếp
          </Button>
          <Button variant="dark" disabled={isSubmitting} onClick={onConfirm}>
            {isSubmitting && <Loader2 className="size-4 animate-spin" />}
            {isSubmitting ? 'Đang nộp…' : 'Nộp bài'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
