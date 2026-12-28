import type { RoomStatus } from '@/Models/examRoom.model';
import { cn } from '@/lib/utils';
import { ROOM_STATUS_LABEL } from '../roomDisplay';

const STATUS_CLASS: Record<RoomStatus, string> = {
  scheduled: 'border-ink/30 text-ink',
  ongoing: 'border-ink bg-ink text-white',
  ended: 'border-graphite/20 text-graphite/70',
  closed: 'border-graphite/15 bg-graphite/5 text-graphite/60',
};

export function RoomStatusBadge({
  status,
  className,
}: {
  status: RoomStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        STATUS_CLASS[status],
        className
      )}
    >
      {status === 'ongoing' && (
        <span
          aria-hidden="true"
          className="size-1.5 rounded-full bg-white motion-safe:animate-pulse"
        />
      )}
      {ROOM_STATUS_LABEL[status]}
    </span>
  );
}
