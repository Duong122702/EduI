import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

/** Thời gian chờ sau lần gõ cuối trước khi tự nhảy trang. */
const COMMIT_DELAY_MS = 500;

type PaginationProps = {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  className?: string;
};

/**
 * Điều hướng trang: về đầu / trước / ô nhập số trang / sau / về cuối.
 * Ô số trang cho sửa trực tiếp: Enter hoặc rời ô thì nhảy ngay, ngừng gõ
 * nửa giây cũng tự nhảy. Số vượt khoảng được kẹp về 1..totalPages.
 */
export function Pagination({
  page,
  totalPages,
  onPageChange,
  className,
}: PaginationProps) {
  const [draft, setDraft] = useState(String(page));
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Đồng bộ ô nhập khi trang đổi từ bên ngoài (nút, bộ lọc reset về 1…)
  useEffect(() => {
    setDraft(String(page));
  }, [page]);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const goTo = (target: number) => {
    clearTimeout(timerRef.current);
    const next = Math.min(Math.max(target, 1), totalPages);
    setDraft(String(next));
    if (next !== page) onPageChange(next);
  };

  const commitDraft = () => {
    const value = Number.parseInt(draft, 10);
    if (Number.isNaN(value)) {
      clearTimeout(timerRef.current);
      setDraft(String(page));
      return;
    }
    goTo(value);
  };

  const handleChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, String(totalPages).length);
    setDraft(digits);
    clearTimeout(timerRef.current);
    if (digits) {
      timerRef.current = setTimeout(
        () => goTo(Number.parseInt(digits, 10)),
        COMMIT_DELAY_MS
      );
    }
  };

  const isFirst = page <= 1;
  const isLast = page >= totalPages;
  const digitWidth = Math.max(String(totalPages).length, 2);

  return (
    <div className={cn('flex items-center gap-1', className)}>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Trang đầu"
        title="Trang đầu"
        disabled={isFirst}
        onClick={() => goTo(1)}
      >
        <ChevronsLeft />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Trang trước"
        title="Trang trước"
        disabled={isFirst}
        onClick={() => goTo(page - 1)}
      >
        <ChevronLeft />
      </Button>

      <label className="text-graphite flex items-center gap-1.5 px-1 text-sm tabular-nums">
        <span>Trang</span>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label={`Số trang, từ 1 đến ${totalPages}`}
          value={draft}
          onChange={(e) => handleChange(e.target.value)}
          onFocus={(e) => e.target.select()}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitDraft();
            } else if (e.key === 'Escape') {
              clearTimeout(timerRef.current);
              setDraft(String(page));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              goTo(page + 1);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              goTo(page - 1);
            }
          }}
          disabled={totalPages <= 1}
          style={{ width: `calc(${digitWidth}ch + 1.25rem)` }}
          className="border-ink/15 hover:border-ink/30 focus-visible:border-ink/40 focus-visible:ring-ink/15 h-8 rounded-lg border bg-white px-2 text-center font-medium transition-colors outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-60"
        />
        <span className="text-graphite/60">
          / {totalPages.toLocaleString('vi-VN')}
        </span>
      </label>

      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Trang sau"
        title="Trang sau"
        disabled={isLast}
        onClick={() => goTo(page + 1)}
      >
        <ChevronRight />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Trang cuối"
        title="Trang cuối"
        disabled={isLast}
        onClick={() => goTo(totalPages)}
      >
        <ChevronsRight />
      </Button>
    </div>
  );
}

export default Pagination;
