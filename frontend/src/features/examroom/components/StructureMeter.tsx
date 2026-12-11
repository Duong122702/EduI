import { cn } from '@/lib/utils';
import { examStructureTotal, type ExamPart } from '@/utils/examStructure';

/**
 * Mỗi ô là một câu trong cấu trúc đề; ô được tô khi đề đã có câu đó. Đọc như
 * một hàng trên phiếu tô đáp án. Thừa câu -> cả hàng chuyển màu đỏ.
 */
function SlotStrip({ total, count }: { total: number; count: number }) {
  const filled = Math.min(count, total);
  const isOver = count > total;
  return (
    <div aria-hidden="true" className="mt-1.5 flex h-2 gap-px">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn(
            'flex-1 rounded-[1px]',
            i >= filled ? 'bg-ink/12' : isOver ? 'bg-pen' : 'bg-ink'
          )}
        />
      ))}
    </div>
  );
}

interface StructureMeterProps {
  subject: string;
  count: number;
  className?: string;
}

/** Tổng số câu của đề so với cấu trúc đề tốt nghiệp của môn. */
export function StructureMeter({
  subject,
  count,
  className,
}: StructureMeterProps) {
  const total = examStructureTotal(subject);

  if (!total) {
    return (
      <p className={cn('text-graphite text-sm tabular-nums', className)}>
        {count} câu
      </p>
    );
  }

  return (
    <div
      className={cn('w-40', className)}
      title={`Cấu trúc đề tốt nghiệp môn ${subject} có tối đa ${total} câu`}
    >
      <p className="text-sm tabular-nums">
        <span className="text-graphite font-semibold">{count}</span>
        <span className="text-graphite/60">/{total} câu</span>
        {count === total && (
          <span className="text-ink ml-1.5 text-xs">đủ cấu trúc</span>
        )}
      </p>
      <SlotStrip total={total} count={count} />
    </div>
  );
}

interface PartMeterProps {
  part: ExamPart;
  count: number;
  /** id của tiêu đề phần, để vùng nội dung tham chiếu bằng aria-labelledby. */
  headingId?: string;
  className?: string;
}

/** Một phần của đề (Phần I, II, III) và số câu đã có so với giới hạn của phần. */
export function PartMeter({
  part,
  count,
  headingId,
  className,
}: PartMeterProps) {
  const over = count - part.limit;
  // Dạng câu không có trong cấu trúc đề của môn (vd. Đúng/Sai trong đề Tiếng Anh).
  if (part.limit === 0) {
    return (
      <div className={className}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <h3
            id={headingId}
            className="font-display text-graphite text-sm font-semibold"
          >
            Phần {part.numeral}. {part.name}
          </h3>
          <p className="text-sm tabular-nums">
            <span className="text-graphite font-semibold">{count}</span>
            <span className="text-graphite/60"> câu</span>
            <span className="text-pen ml-1.5 text-xs">ngoài cấu trúc đề</span>
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className={className}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3
          id={headingId}
          className="font-display text-graphite text-sm font-semibold"
        >
          Phần {part.numeral}. {part.name}
        </h3>
        <p className="text-sm tabular-nums">
          <span
            className={cn(
              'font-semibold',
              over > 0 ? 'text-pen' : 'text-graphite'
            )}
          >
            {count}
          </span>
          <span className="text-graphite/60">/{part.limit} câu</span>
          {over > 0 && (
            <span className="text-pen ml-1.5 text-xs">thừa {over} câu</span>
          )}
        </p>
      </div>
      <SlotStrip total={part.limit} count={count} />
    </div>
  );
}
