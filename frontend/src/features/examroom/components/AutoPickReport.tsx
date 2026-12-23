import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { LEVEL_SCALE, QUESTION_LEVELS } from '@/constants/levelScale';
import type { AutoPickPartResult } from '@/api/exam/autoPick.api';
import { cn } from '@/lib/utils';
import { normalizeQuestionType, type ExamPart } from '@/utils/examStructure';

interface AutoPickReportProps {
  parts: AutoPickPartResult[];
  examParts: ExamPart[];
  onClose: () => void;
}

/** Tóm tắt lần tự chọn gần nhất: đủ câu chưa, mức độ nào bị lệch so với tỉ lệ. */
export function AutoPickReport({
  parts,
  examParts,
  onClose,
}: AutoPickReportProps) {
  const requested = parts.reduce((s, p) => s + p.requested, 0);
  const picked = parts.reduce((s, p) => s + p.picked, 0);

  const levelTotals = QUESTION_LEVELS.map((level) => {
    const rows = parts.flatMap((p) =>
      p.levels.filter((l) => l.level === level)
    );
    return {
      level,
      wanted: rows.reduce((s, l) => s + l.wanted, 0),
      picked: rows.reduce((s, l) => s + l.picked, 0),
    };
  });

  const partLabel = (questionType: string) => {
    const part = examParts.find(
      (p) => p.type === normalizeQuestionType(questionType)
    );
    return part ? `Phần ${part.numeral} (${part.name})` : questionType;
  };

  const shortParts = parts.filter((p) => p.picked < p.requested);
  // Mức thiếu câu trong một phần nhưng phần đó vẫn đủ nhờ lấy câu mức khác bù vào.
  const substituted = parts.flatMap((p) =>
    p.levels
      .filter((l) => l.available < l.wanted)
      .map((l) => ({ part: p.questionType, ...l }))
  );

  const complete = shortParts.length === 0;
  const onTarget = complete && levelTotals.every((l) => l.wanted === l.picked);

  return (
    <section
      aria-label="Kết quả tự động chọn câu"
      className={cn(
        'rounded-2xl border px-5 py-4',
        complete ? 'border-ink/15 bg-sheet' : 'border-pen/25 bg-pen/5'
      )}
    >
      <div className="flex items-start gap-3">
        {complete ? (
          <CheckCircle2 className="text-ink mt-0.5 size-5 shrink-0" />
        ) : (
          <AlertTriangle className="text-pen mt-0.5 size-5 shrink-0" />
        )}
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <p className="text-graphite text-sm font-semibold">
              Đã tự chọn {picked}/{requested} câu
            </p>
            <p className="text-graphite/70 mt-0.5 text-sm">
              {onTarget
                ? 'Đủ câu và đúng tỉ lệ mức độ đã đặt. Xem lại từng phần bên dưới trước khi lưu.'
                : complete
                  ? 'Đủ câu, nhưng vài mức độ không đủ câu nên đã lấy câu ở mức gần nhất bù vào.'
                  : 'Ngân hàng không đủ câu phù hợp. Chọn thêm câu bằng tay, nới chủ đề hoặc bổ sung câu vào ngân hàng.'}
            </p>
          </div>

          <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm tabular-nums">
            {levelTotals.map((l) => (
              <li key={l.level} className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: LEVEL_SCALE[l.level].fill }}
                />
                <span className="text-graphite/80">{l.level}</span>
                <span
                  className={cn(
                    'font-medium',
                    l.picked === l.wanted ? 'text-graphite' : 'text-pen'
                  )}
                >
                  {l.picked}/{l.wanted}
                </span>
              </li>
            ))}
          </ul>

          {(shortParts.length > 0 || substituted.length > 0) && (
            <ul className="text-graphite/80 list-disc space-y-1 pl-5 text-sm">
              {shortParts.map((p) => (
                <li key={p.questionType}>
                  {partLabel(p.questionType)}: thiếu{' '}
                  <strong>{p.requested - p.picked}</strong> câu.
                </li>
              ))}
              {substituted.map((s) => (
                <li key={`${s.part}-${s.level}`}>
                  {partLabel(s.part)}: cần {s.wanted} câu {s.level}, ngân hàng
                  chỉ có {s.available}.
                </li>
              ))}
            </ul>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng kết quả tự động chọn câu"
          className="text-graphite/60 hover:text-graphite focus-visible:ring-ink/40 shrink-0 rounded p-0.5 outline-none focus-visible:ring-2"
        >
          <X className="size-4" />
        </button>
      </div>
    </section>
  );
}
