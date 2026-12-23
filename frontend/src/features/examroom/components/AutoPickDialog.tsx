import { useEffect, useId, useMemo, useState } from 'react';
import { AlertCircle, Loader2, Search, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  LEVEL_SCALE,
  QUESTION_LEVELS,
  type QuestionLevel,
} from '@/constants/levelScale';
import { useAutoPick } from '@/hooks/Exam/useAutoPick';
import { useTopics } from '@/hooks/Question/useTopics';
import { cn } from '@/lib/utils';
import { apiErrorMessage } from '@/utils/apiErrorMessage';
import type { ExamPart } from '@/utils/examStructure';
import { allocateLevels } from '@/utils/levelAllocation';
import type { AutoPickResult } from '@/api/exam/autoPick.api';
import { fieldHintClass } from '@/features/questionbank/components/AddQuestioSheet/formStyles';

type Ratios = Record<QuestionLevel, number>;

const RATIO_PRESETS: { label: string; ratios: Ratios }[] = [
  {
    label: 'Cơ bản',
    ratios: {
      'Nhận biết': 50,
      'Thông hiểu': 30,
      'Vận dụng': 15,
      'Vận dụng cao': 5,
    },
  },
  {
    label: 'Chuẩn',
    ratios: {
      'Nhận biết': 40,
      'Thông hiểu': 30,
      'Vận dụng': 20,
      'Vận dụng cao': 10,
    },
  },
  {
    label: 'Phân hoá',
    ratios: {
      'Nhận biết': 30,
      'Thông hiểu': 30,
      'Vận dụng': 25,
      'Vận dụng cao': 15,
    },
  },
];

const DEFAULT_RATIOS = RATIO_PRESETS[1].ratios;
// Tỉ lệ mức độ thường dùng lại giữa các đề nên được nhớ trên máy.
const RATIOS_STORAGE_KEY = 'autoPick.levelRatios';

const loadRatios = (): Ratios => {
  try {
    const saved = JSON.parse(localStorage.getItem(RATIOS_STORAGE_KEY) ?? '');
    if (QUESTION_LEVELS.every((l) => Number.isFinite(saved?.[l]))) return saved;
  } catch {
    /* chưa lưu hoặc dữ liệu hỏng -> dùng mặc định */
  }
  return DEFAULT_RATIOS;
};

const sameRatios = (a: Ratios, b: Ratios) =>
  QUESTION_LEVELS.every((l) => a[l] === b[l]);

const toInt = (raw: string, max: number) => {
  const n = Math.round(Number(raw));
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0;
};

interface AutoPickDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subject: string;
  parts: ExamPart[];
  /** Số câu đang chọn tay: tự chọn sẽ thay thế toàn bộ. */
  pickedCount: number;
  onPicked: (result: AutoPickResult) => void;
}

export function AutoPickDialog({
  open,
  onOpenChange,
  subject,
  parts,
  pickedCount,
  onPicked,
}: AutoPickDialogProps) {
  const countsHeadingId = useId();
  const levelsHeadingId = useId();
  const topicsHeadingId = useId();

  const [partCounts, setPartCounts] = useState<Record<string, number>>({});
  const [ratios, setRatios] = useState<Ratios>(loadRatios);
  const [topics, setTopics] = useState<string[]>([]);
  const [topicSearch, setTopicSearch] = useState('');

  const { mutate: autoPick, isPending, error, reset } = useAutoPick();
  const { topics: allTopics, isLoading: topicsLoading } = useTopics(
    subject || undefined,
    open && Boolean(subject)
  );

  // Đổi môn: số câu mỗi phần về đủ theo cấu trúc, bỏ các chủ đề của môn cũ.
  useEffect(() => {
    setPartCounts(Object.fromEntries(parts.map((p) => [p.type, p.limit])));
    setTopics([]);
    setTopicSearch('');
  }, [parts]);

  useEffect(() => {
    if (open) reset();
  }, [open, reset]);

  const countOf = (part: ExamPart) => partCounts[part.type] ?? part.limit;
  const totalQuestions = parts.reduce((s, p) => s + countOf(p), 0);
  const ratioSum = QUESTION_LEVELS.reduce((s, l) => s + (ratios[l] || 0), 0);
  const ratioValid = ratioSum === 100;

  // Số câu mỗi mức trên toàn đề, tính đúng như backend sẽ chia.
  const levelTotals = useMemo(() => {
    const perPart = allocateLevels(
      parts.map((p) => partCounts[p.type] ?? p.limit),
      ratios
    );
    return Object.fromEntries(
      QUESTION_LEVELS.map((l) => [l, perPart.reduce((s, c) => s + c[l], 0)])
    ) as Ratios;
  }, [parts, partCounts, ratios]);

  const visibleTopics = useMemo(() => {
    const q = topicSearch.trim().toLowerCase();
    return q ? allTopics.filter((t) => t.toLowerCase().includes(q)) : allTopics;
  }, [allTopics, topicSearch]);

  const setRatio = (level: QuestionLevel, value: number) => {
    const next = { ...ratios, [level]: value };
    setRatios(next);
    localStorage.setItem(RATIOS_STORAGE_KEY, JSON.stringify(next));
  };

  const applyPreset = (preset: Ratios) => {
    setRatios(preset);
    localStorage.setItem(RATIOS_STORAGE_KEY, JSON.stringify(preset));
  };

  const toggleTopic = (topic: string) =>
    setTopics((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );

  const canSubmit = ratioValid && totalQuestions > 0 && !isPending;

  const handleSubmit = () => {
    if (!canSubmit) return;
    autoPick(
      {
        subject,
        levelRatios: ratios,
        topics,
        partCounts: Object.fromEntries(parts.map((p) => [p.type, countOf(p)])),
      },
      {
        onSuccess: (result) => {
          onPicked(result);
          onOpenChange(false);
        },
      }
    );
  };

  const errorMessage = error
    ? (apiErrorMessage(error) ??
      'Không chọn được câu. Kiểm tra kết nối mạng rồi thử lại.')
    : '';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 rounded-2xl p-0 sm:max-w-2xl">
        <DialogHeader className="border-ink/10 gap-1 border-b px-6 pt-6 pb-4 text-left">
          <DialogTitle className="font-display text-graphite text-lg font-semibold">
            Tự động chọn câu từ ngân hàng
          </DialogTitle>
          <DialogDescription className="text-graphite/70 text-sm">
            Môn {subject}. Câu được chọn ngẫu nhiên theo tỉ lệ mức độ và chủ đề
            bên dưới; bạn vẫn xem và đổi được từng câu trước khi lưu đề.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Số câu mỗi phần */}
          <section aria-labelledby={countsHeadingId} className="space-y-3">
            <h3
              id={countsHeadingId}
              className="text-graphite text-sm font-semibold"
            >
              Số câu mỗi phần
            </h3>
            <ul className="space-y-2">
              {parts.map((part) => (
                <li
                  key={part.type}
                  className="flex items-center justify-between gap-3"
                >
                  <label
                    htmlFor={`${countsHeadingId}-${part.type}`}
                    className="text-graphite min-w-0 text-sm"
                  >
                    <span className="font-medium">Phần {part.numeral}.</span>{' '}
                    {part.name}
                  </label>
                  <span className="flex shrink-0 items-center gap-2 text-sm tabular-nums">
                    <Input
                      id={`${countsHeadingId}-${part.type}`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={part.limit}
                      value={countOf(part)}
                      onChange={(e) =>
                        setPartCounts((prev) => ({
                          ...prev,
                          [part.type]: toInt(e.target.value, part.limit),
                        }))
                      }
                      className="border-ink/15 h-9 w-20 rounded-lg bg-white text-right text-sm"
                    />
                    <span className="text-graphite/60 w-10">
                      / {part.limit}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* Tỉ lệ mức độ */}
          <section aria-labelledby={levelsHeadingId} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3
                id={levelsHeadingId}
                className="text-graphite text-sm font-semibold"
              >
                Tỉ lệ mức độ
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {RATIO_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    aria-pressed={sameRatios(ratios, preset.ratios)}
                    onClick={() => applyPreset(preset.ratios)}
                    title={QUESTION_LEVELS.map(
                      (l) => `${l} ${preset.ratios[l]}%`
                    ).join(', ')}
                    className="border-ink/12 text-graphite/80 hover:border-ink/30 focus-visible:ring-ink/40 aria-pressed:border-ink aria-pressed:bg-ink/5 aria-pressed:text-ink h-7 rounded-full border px-3 text-xs outline-none focus-visible:ring-2"
                  >
                    {preset.label}{' '}
                    <span className="tabular-nums opacity-70">
                      {QUESTION_LEVELS.map((l) => preset.ratios[l]).join('·')}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Thanh phân bố */}
            <div
              aria-hidden="true"
              className="bg-sheet flex h-2.5 overflow-hidden rounded-full"
            >
              {QUESTION_LEVELS.map((l) => (
                <span
                  key={l}
                  style={{
                    width: `${ratioSum > 0 ? (ratios[l] / Math.max(ratioSum, 100)) * 100 : 0}%`,
                    backgroundColor: LEVEL_SCALE[l].fill,
                  }}
                />
              ))}
            </div>

            <ul className="grid gap-2 sm:grid-cols-2">
              {QUESTION_LEVELS.map((level) => (
                <li
                  key={level}
                  className="border-ink/10 flex items-center gap-3 rounded-xl border px-3 py-2"
                >
                  <span
                    aria-hidden="true"
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: LEVEL_SCALE[level].fill }}
                  />
                  <label
                    htmlFor={`${levelsHeadingId}-${level}`}
                    className="text-graphite min-w-0 flex-1 text-sm"
                  >
                    {level}
                    <span className="text-graphite/60 block text-xs tabular-nums">
                      {ratioValid ? `${levelTotals[level]} câu` : '—'}
                    </span>
                  </label>
                  <span className="relative shrink-0">
                    <Input
                      id={`${levelsHeadingId}-${level}`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={100}
                      value={ratios[level]}
                      onChange={(e) =>
                        setRatio(level, toInt(e.target.value, 100))
                      }
                      className="border-ink/15 h-9 w-20 rounded-lg bg-white pr-7 text-right text-sm"
                    />
                    <span
                      aria-hidden="true"
                      className="text-graphite/60 pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm"
                    >
                      %
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <p
              aria-live="polite"
              className={cn(
                'text-xs tabular-nums',
                ratioValid ? 'text-graphite/60' : 'text-pen font-medium'
              )}
            >
              {ratioValid
                ? `Tổng 100% · ${totalQuestions} câu`
                : `Tổng đang là ${ratioSum}%, cần đúng 100%.`}
            </p>
          </section>

          {/* Chủ đề */}
          <section aria-labelledby={topicsHeadingId} className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3
                id={topicsHeadingId}
                className="text-graphite text-sm font-semibold"
              >
                Chủ đề được phép
              </h3>
              <p className={fieldHintClass} aria-live="polite">
                {topics.length === 0
                  ? 'Đang lấy câu thuộc mọi chủ đề'
                  : `Đã chọn ${topics.length} chủ đề`}
                {topics.length > 0 && (
                  <>
                    {' · '}
                    <button
                      type="button"
                      onClick={() => setTopics([])}
                      className="text-ink font-medium underline-offset-2 hover:underline"
                    >
                      Bỏ chọn
                    </button>
                  </>
                )}
              </p>
            </div>

            {topicsLoading ? (
              <p className="text-graphite/70 flex items-center gap-2 text-sm">
                <Loader2 className="size-4 animate-spin" />
                Đang tải chủ đề…
              </p>
            ) : allTopics.length === 0 ? (
              <p className={fieldHintClass}>
                Câu hỏi môn {subject} chưa được gắn chủ đề nào, nên sẽ lấy câu
                từ toàn bộ ngân hàng của môn.
              </p>
            ) : (
              <>
                {allTopics.length > 8 && (
                  <div className="relative">
                    <Search
                      aria-hidden="true"
                      className="text-graphite/50 pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                    />
                    <Input
                      type="search"
                      value={topicSearch}
                      onChange={(e) => setTopicSearch(e.target.value)}
                      placeholder="Tìm chủ đề"
                      aria-label="Tìm chủ đề"
                      className="border-ink/15 h-9 rounded-lg bg-white pl-9 text-sm"
                    />
                  </div>
                )}
                <div
                  role="group"
                  aria-labelledby={topicsHeadingId}
                  className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto"
                >
                  {visibleTopics.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      aria-pressed={topics.includes(topic)}
                      onClick={() => toggleTopic(topic)}
                      className="border-ink/12 text-graphite/80 hover:border-ink/30 focus-visible:ring-ink/40 aria-pressed:border-ink aria-pressed:bg-ink max-w-full truncate rounded-full border px-3 py-1 text-xs outline-none focus-visible:ring-2 aria-pressed:text-white"
                    >
                      {topic}
                    </button>
                  ))}
                  {visibleTopics.length === 0 && (
                    <p className={fieldHintClass}>
                      Không có chủ đề nào chứa “{topicSearch.trim()}”.
                    </p>
                  )}
                </div>
                <p className={fieldHintClass}>
                  Câu có nhiều chủ đề được lấy nếu có ít nhất một chủ đề nằm
                  trong danh sách đã chọn.
                </p>
              </>
            )}
          </section>

          {errorMessage && (
            <div
              role="alert"
              className="border-pen/25 bg-pen/5 text-graphite flex items-start gap-2 rounded-xl border px-4 py-3 text-sm"
            >
              <AlertCircle className="text-pen mt-0.5 size-4 shrink-0" />
              {errorMessage}
            </div>
          )}
        </div>

        <DialogFooter className="border-ink/10 mx-0 mb-0 flex-row flex-wrap items-center justify-between gap-3 rounded-b-2xl border-t bg-white px-6 py-4 sm:justify-between">
          <p className="text-graphite/70 text-sm">
            {pickedCount > 0
              ? `Sẽ thay thế ${pickedCount} câu đang chọn.`
              : ' '}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              className="h-10"
              onClick={() => onOpenChange(false)}
            >
              Huỷ
            </Button>
            <Button
              type="button"
              className="bg-ink hover:bg-ink/90 h-10 px-5 text-white"
              disabled={!canSubmit}
              onClick={handleSubmit}
            >
              {isPending ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {isPending ? 'Đang chọn…' : 'Chọn câu'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
