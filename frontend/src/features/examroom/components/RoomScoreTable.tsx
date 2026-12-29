import { useMemo, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useRoomSubmissions } from '@/hooks/ExamRoom/useRoom';
import type {
  RoomStatus,
  RoomSubmission,
  ScoreStats,
} from '@/Models/examRoom.model';
import { cn } from '@/lib/utils';
import { formatDateTime } from '@/utils/dateTime';
import { formatScore } from '@/utils/score';

type SortKey = 'name' | 'score';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'name', label: 'Tên' },
  { key: 'score', label: 'Điểm' },
];

/** Bảng điểm của phòng: mọi bài làm (kể cả nhiều lượt) kèm điểm đã chấm. */
export function RoomScoreTable({
  roomId,
  status,
}: {
  roomId: string;
  status: RoomStatus;
}) {
  const { data, isPending, refetch, isFetching } = useRoomSubmissions(
    roomId,
    status
  );
  const [sort, setSort] = useState<SortKey>('name');

  const rows = useMemo(() => {
    const list = data?.submissions ?? [];
    if (sort === 'name') return list;
    // Điểm cao trước; bài chưa có điểm xuống cuối, giữ thứ tự tên.
    return [...list].sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  }, [data, sort]);

  return (
    <section
      aria-labelledby="room-scores-heading"
      className="border-ink/10 rounded-2xl border bg-white p-5"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="room-scores-heading"
            className="font-display text-graphite text-base font-semibold"
          >
            Bảng điểm
          </h2>
          {data && (
            <p className="text-graphite/65 mt-0.5 text-sm">
              Thang điểm {formatScore(data.maxScore)}, {data.questionCount} câu.
              Bài nộp được chấm tự động.
            </p>
          )}
        </div>
        {data && data.submissions.length > 1 && (
          <div
            role="group"
            aria-label="Xếp bảng điểm theo"
            className="border-ink/15 flex rounded-full border p-0.5 text-sm"
          >
            {SORTS.map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={sort === option.key}
                onClick={() => setSort(option.key)}
                className={cn(
                  'focus-visible:ring-ink/40 rounded-full px-3 py-1 font-medium outline-none focus-visible:ring-2',
                  sort === option.key
                    ? 'bg-ink text-white'
                    : 'text-graphite/70 hover:bg-sheet'
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {data ? (
        <>
          <Stats stats={data.stats} />
          {rows.length ? (
            <ScoreRows rows={rows} maxScore={data.maxScore} />
          ) : (
            <p className="text-graphite/60 mt-4 text-sm">
              Chưa có bài làm nào.
            </p>
          )}
        </>
      ) : isPending ? (
        <p className="text-graphite/60 mt-4 flex items-center gap-2 text-sm">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Đang tải bảng điểm…
        </p>
      ) : (
        <div
          role="alert"
          className="text-graphite mt-4 flex flex-wrap items-center gap-3 text-sm"
        >
          <AlertCircle className="text-pen size-4" aria-hidden="true" />
          Chưa tải được bảng điểm.
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            Thử lại
          </Button>
        </div>
      )}
    </section>
  );
}

function Stats({ stats }: { stats: ScoreStats }) {
  const items = [
    { label: 'Đã chấm', value: stats.gradedCount.toLocaleString('vi-VN') },
    { label: 'Điểm trung bình', value: score(stats.average) },
    { label: 'Cao nhất', value: score(stats.highest) },
    { label: 'Thấp nhất', value: score(stats.lowest) },
  ];
  return (
    <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="bg-sheet/70 rounded-xl px-4 py-3">
          <dt className="text-graphite/65 text-xs font-medium">{item.label}</dt>
          <dd className="font-display text-graphite mt-1 text-2xl font-bold tabular-nums">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const score = (value: number | null) =>
  value === null ? '—' : formatScore(value);

const th = 'px-3 py-2 text-left text-xs font-medium whitespace-nowrap';

function ScoreRows({
  rows,
  maxScore,
}: {
  rows: RoomSubmission[];
  maxScore: number;
}) {
  // Phòng không ghi nhận rời trang (hoặc chưa ai rời): khỏi chiếm một cột.
  const showLeaves = rows.some((row) => row.violationCount > 0);
  return (
    <div className="border-ink/10 mt-4 overflow-x-auto rounded-xl border">
      <table className="w-full min-w-[40rem] text-sm">
        <thead className="bg-sheet/70 text-graphite/65">
          <tr>
            <th scope="col" className={th}>
              Học sinh
            </th>
            <th scope="col" className={th}>
              Mã đề
            </th>
            <th scope="col" className={th}>
              Nộp lúc
            </th>
            <th scope="col" className={cn(th, 'text-right')}>
              Đã làm
            </th>
            <th scope="col" className={cn(th, 'text-right')}>
              Đúng
            </th>
            {showLeaves && (
              <th scope="col" className={cn(th, 'text-right')}>
                Rời trang
              </th>
            )}
            <th scope="col" className={cn(th, 'text-right')}>
              Điểm
            </th>
          </tr>
        </thead>
        <tbody className="divide-ink/10 divide-y">
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="px-3 py-2.5">
                <p className="text-graphite font-medium">
                  {row.studentName || row.studentEmail}
                  {row.attempt > 1 && (
                    <span className="bg-sheet text-graphite/70 ml-2 rounded-full px-2 py-0.5 text-xs font-medium">
                      Lượt {row.attempt}
                    </span>
                  )}
                </p>
                {row.studentName && (
                  <p className="text-graphite/55 text-xs">{row.studentEmail}</p>
                )}
              </td>
              <td className="text-graphite px-3 py-2.5 tabular-nums">
                {row.paperCode}
              </td>
              <td className="text-graphite/80 px-3 py-2.5 whitespace-nowrap tabular-nums">
                {row.submittedAt ? formatDateTime(row.submittedAt) : '—'}
              </td>
              <td className="text-graphite/80 px-3 py-2.5 text-right tabular-nums">
                {row.answeredCount}
              </td>
              <td className="text-graphite/80 px-3 py-2.5 text-right tabular-nums">
                {row.status === 'graded' ? row.correctCount : '—'}
              </td>
              {showLeaves && (
                <td className="px-3 py-2.5 text-right">
                  <LeaveCell row={row} />
                </td>
              )}
              <td className="px-3 py-2.5 text-right">
                {row.score !== null ? (
                  <span
                    className={cn(
                      'font-display text-base font-bold tabular-nums',
                      row.score * 2 < maxScore ? 'text-pen' : 'text-ink'
                    )}
                  >
                    {formatScore(row.score)}
                  </span>
                ) : (
                  <span className="bg-ink/10 text-ink rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap">
                    {row.status === 'doing' ? 'Đang làm' : 'Đang chấm'}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function LeaveCell({ row }: { row: RoomSubmission }) {
  if (row.violationCount === 0) {
    return <span className="text-graphite/40">0</span>;
  }
  const times = row.violationTimes.map((at) => formatDateTime(at)).join('\n');
  return (
    <span className="inline-flex flex-col items-end gap-0.5">
      <span
        className="text-pen cursor-help font-semibold tabular-nums underline decoration-dotted underline-offset-2"
        title={`Rời trang lúc:\n${times}`}
      >
        {row.violationCount} lần
      </span>
      {row.autoSubmitted && (
        <span className="bg-pen/10 text-pen rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap">
          Tự nộp
        </span>
      )}
    </span>
  );
}
