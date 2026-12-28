import { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ExamCountdownProps {
  /** Hạn nộp (giờ server). */
  deadline: string;
  /** Giờ server - giờ máy, đo lúc tải bài: đồng hồ máy học sinh sai cũng không sao. */
  clockOffsetMs: number;
  onExpire: () => void;
  className?: string;
}

const WARN_MS = 5 * 60_000;
const DANGER_MS = 60_000;

function format(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Thời gian còn lại. Tự đếm mỗi giây, không làm cả trang vẽ lại. */
export function ExamCountdown({
  deadline,
  clockOffsetMs,
  onExpire,
  className,
}: ExamCountdownProps) {
  const end = Date.parse(deadline);
  const [remaining, setRemaining] = useState(
    () => end - (Date.now() + clockOffsetMs)
  );
  const [announcement, setAnnouncement] = useState('');
  const expired = useRef(false);
  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    const left = () => end - (Date.now() + clockOffsetMs);
    // Mở bài khi đã dưới 5 / 1 phút thì không đọc lại cảnh báo đó.
    let warned = left() <= WARN_MS;
    let dangered = left() <= DANGER_MS;
    const tick = () => {
      const now = left();
      setRemaining(now);
      if (!warned && now <= WARN_MS) {
        warned = true;
        setAnnouncement('Còn 5 phút làm bài.');
      }
      if (!dangered && now <= DANGER_MS) {
        dangered = true;
        setAnnouncement('Còn 1 phút làm bài.');
      }
      if (now <= 0 && !expired.current) {
        expired.current = true;
        onExpireRef.current();
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [end, clockOffsetMs]);

  const level =
    remaining <= DANGER_MS ? 'danger' : remaining <= WARN_MS ? 'warn' : 'ok';

  return (
    <div
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 font-semibold tabular-nums transition-colors',
        level === 'ok' && 'border-ink/15 text-ink bg-white',
        level === 'warn' && 'border-pen/30 bg-pen/5 text-pen',
        level === 'danger' &&
          'border-pen bg-pen text-white motion-safe:animate-pulse',
        className
      )}
    >
      <Clock aria-hidden="true" className="size-4" />
      <span className="sr-only">Thời gian còn lại: </span>
      <time>{format(remaining)}</time>
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}
