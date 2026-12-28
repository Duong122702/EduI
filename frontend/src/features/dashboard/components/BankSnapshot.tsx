import { LEVEL_SCALE, type QuestionLevel } from '@/constants/levelScale';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

interface BankSnapshotProps {
  isPending: boolean;
  total: number;
  byLevel: { level: QuestionLevel; count: number }[];
  unleveled: number;
  subjects: { subject: string; count: number }[];
  isSubjectsPending: boolean;
}

const vi = (n: number) => n.toLocaleString('vi-VN');
const percent = (count: number, total: number) =>
  total > 0 ? (count / total) * 100 : 0;

/**
 * Kho câu hỏi nhìn nhanh: một thanh chia theo 4 mức độ và số câu của từng môn,
 * để biết môn nào còn mỏng trước khi ráp đề.
 */
export function BankSnapshot({
  isPending,
  total,
  byLevel,
  unleveled,
  subjects,
  isSubjectsPending,
}: BankSnapshotProps) {
  const sortedSubjects = [...subjects].sort((a, b) => b.count - a.count);
  const maxSubject = sortedSubjects[0]?.count ?? 0;

  return (
    <section
      aria-labelledby="bank-snapshot-heading"
      className="border-ink/10 rounded-2xl border bg-white"
    >
      <div className="border-ink/10 flex items-center justify-between gap-4 border-b px-5 py-4">
        <h2
          id="bank-snapshot-heading"
          className="font-display text-graphite font-semibold"
        >
          Ngân hàng câu hỏi
        </h2>
        <Link
          to="/dashboard/questions"
          className="text-primary-dark hover:text-ink focus-visible:ring-ink/40 flex items-center gap-1 rounded text-sm font-medium outline-none focus-visible:ring-2"
        >
          Mở kho
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>

      <div className="space-y-6 p-5">
        {/* Mức độ */}
        <div>
          <h3 className="text-graphite/70 text-sm font-medium">Theo mức độ</h3>
          <div
            role="img"
            aria-label={
              isPending
                ? 'Đang tải phân bố mức độ'
                : byLevel.map((l) => `${l.level}: ${l.count} câu`).join(', ')
            }
            className="bg-ink/8 mt-2.5 flex h-2.5 gap-px overflow-hidden rounded-full"
          >
            {!isPending &&
              byLevel.map(({ level, count }) =>
                count > 0 ? (
                  <span
                    key={level}
                    className="h-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
                    style={{
                      width: `${percent(count, total)}%`,
                      backgroundColor: LEVEL_SCALE[level].fill,
                    }}
                  />
                ) : null
              )}
          </div>
          <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
            {byLevel.map(({ level, count }) => (
              <li key={level} className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: LEVEL_SCALE[level].fill }}
                />
                <span className="text-graphite/70 flex-1 truncate">
                  {level}
                </span>
                <span className="text-graphite font-semibold tabular-nums">
                  {isPending ? '–' : vi(count)}
                </span>
              </li>
            ))}
          </ul>
          {!isPending && unleveled > 0 && (
            <p className="text-graphite/60 mt-2 text-xs">
              {vi(unleveled)} câu chưa xếp mức độ.
            </p>
          )}
        </div>

        {/* Môn học */}
        <div>
          <h3 className="text-graphite/70 text-sm font-medium">Theo môn</h3>
          <ul className="mt-2.5 space-y-2.5">
            {sortedSubjects.map(({ subject, count }) => (
              <li
                key={subject}
                className="grid grid-cols-[6.5rem_minmax(0,1fr)_3rem] items-center gap-3 text-sm"
              >
                <span className="text-graphite truncate">{subject}</span>
                <span
                  aria-hidden="true"
                  className="bg-ink/8 block h-2 overflow-hidden rounded-full"
                >
                  <span
                    className="bg-ink block h-full rounded-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
                    style={{
                      width: isSubjectsPending
                        ? '0%'
                        : `${percent(count, maxSubject)}%`,
                    }}
                  />
                </span>
                <span
                  className={`text-right tabular-nums ${
                    count > 0
                      ? 'text-graphite font-semibold'
                      : 'text-graphite/50'
                  }`}
                >
                  {isSubjectsPending ? '–' : vi(count)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
