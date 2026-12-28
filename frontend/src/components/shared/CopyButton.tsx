import { useEffect, useState, type ReactNode } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

type CopyState = 'idle' | 'copied' | 'failed';

interface CopyButtonProps {
  value: string;
  /** Tên nút cho trình đọc màn hình; hiện thành chữ khi `showLabel`. */
  label: string;
  showLabel?: boolean;
  icon?: ReactNode;
  className?: string;
}

/** Nút sao chép vào clipboard, báo "Đã sao chép" trong 2 giây. */
export function CopyButton({
  value,
  label,
  showLabel = false,
  icon = <Copy />,
  className,
}: CopyButtonProps) {
  const [state, setState] = useState<CopyState>('idle');

  useEffect(() => {
    if (state === 'idle') return;
    const timer = setTimeout(() => setState('idle'), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setState('copied');
    } catch {
      setState('failed');
    }
  };

  const status =
    state === 'copied'
      ? 'Đã sao chép'
      : state === 'failed'
        ? 'Không sao chép được'
        : null;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size={showLabel ? 'default' : 'icon-sm'}
        aria-label={showLabel ? undefined : label}
        title={showLabel ? undefined : label}
        onClick={copy}
        className={cn(
          'border-ink/20 text-ink hover:bg-ink/5',
          showLabel && 'h-10 px-4',
          className
        )}
      >
        {state === 'copied' ? <Check /> : icon}
        {showLabel && (status ?? label)}
      </Button>
      <span aria-live="polite" className="sr-only">
        {status}
      </span>
    </>
  );
}
