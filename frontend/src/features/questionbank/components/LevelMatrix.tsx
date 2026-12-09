import { LEVEL_SCALE, type QuestionLevel } from '@/constants/levelScale';
import { cn } from '@/lib/utils';

interface LevelMatrixProps {
  isPending: boolean;
  total: number;
  byLevel: { level: QuestionLevel; count: number }[];
  unleveled: number;
  activeLevel: string;
  onSelectLevel: (level: string) => void;
  isFiltered: boolean;
  topSubject?: { subject: string; count: number };
}

const percent = (count: number, total: number) =>
  total > 0 ? Math.round((count / total) * 100) : 0;

/**
 * Ma trận 4 mức độ: mỗi mức một ô với số câu, tỉ lệ và thanh đo.
 * Bấm vào ô để lọc danh sách theo mức đó, bấm lần nữa để bỏ lọc.
 */
export function LevelMatrix({
  isPending,
  total,
  byLevel,
  unleveled,
  activeLevel,
  onSelectLevel,
  isFiltered,
  topSubject,
}: LevelMatrixProps) {
  return (
    <section
      aria-labelledby="level-matrix-heading"
      className="border-ink/10 rounded-2xl border bg-white p-5 md:p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="level-matrix-heading" className="text-graphite font-semibold">
          Phân bố theo mức độ
        </h2>
        <p className="text-graphite/70 text-sm">
          <span className="text-graphite font-semibold tabular-nums">
            {isPending ? '–' : total.toLocaleString('vi-VN')}
          </span>{' '}
          {isFiltered ? 'câu khớp bộ lọc' : 'câu trong kho'}
          {!isFiltered && topSubject?.subject && (
            <>
              , nhiều nhất là{' '}
              <span className="text-graphite font-semibold">
                {topSubject.subject}
              </span>{' '}
              ({topSubject.count.toLocaleString('vi-VN')} câu)
            </>
          )}
        </p>
      </div>

      <ul className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-3">
        {byLevel.map(({ level, count }) => {
          const share = percent(count, total);
          const isActive = activeLevel === level;
          const { fill } = LEVEL_SCALE[level];

          return (
            <li key={level}>
              <button
                type="button"
                aria-pressed={isActive}
                aria-label={`${level}: ${count} câu, ${share}%. ${
                  isActive ? 'Bấm để bỏ lọc' : 'Bấm để lọc theo mức này'
                }`}
                onClick={() => onSelectLevel(isActive ? '' : level)}
                className={cn(
                  'group focus-visible:ring-ink/40 flex h-full w-full flex-col rounded-xl border p-4 text-left transition-colors outline-none focus-visible:ring-2',
                  isActive
                    ? 'border-ink bg-ink/5'
                    : 'border-ink/10 hover:border-ink/25 hover:bg-sheet/60'
                )}
              >
                <span className="text-graphite flex items-center gap-2 text-sm font-medium">
                  <span
                    aria-hidden="true"
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: fill }}
                  />
                  {level}
                </span>

                <span className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="font-display text-graphite text-3xl font-bold tabular-nums">
                    {isPending ? '–' : count.toLocaleString('vi-VN')}
                  </span>
                  <span className="text-graphite/60 text-sm tabular-nums">
                    {isPending ? '' : `${share}%`}
                  </span>
                </span>

                {/* Thanh đo: rãnh là sắc nhạt của cùng màu mức độ */}
                <span
                  aria-hidden="true"
                  className="mt-3 block h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: `${fill}2e` }}
                >
                  <span
                    className="block h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
                    style={{
                      width: isPending ? '0%' : `${share}%`,
                      backgroundColor: fill,
                    }}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {!isPending && unleveled > 0 && (
        <p className="text-graphite/60 mt-3 text-sm">
          {unleveled.toLocaleString('vi-VN')} câu chưa xếp mức độ (
          {percent(unleveled, total)}%).
        </p>
      )}
    </section>
  );
}
