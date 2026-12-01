import { MixedContent } from '@/components/ui/MixedContent';
import {
  OPTION_KEYS,
  STATEMENT_LABEL,
  isShortAnswer,
  isTrueFalse,
  parseTrueFalseAnswer,
} from '@/utils/questionAnswer';

// Câu từ bản trích xuất PDF dùng imageUrl, câu lưu trong ngân hàng dùng image_url.
type OptionValue = { content?: string; imageUrl?: string | null; image_url?: string | null };
const optionImage = (opt: OptionValue) => opt.imageUrl ?? opt.image_url ?? null;

interface QuestionAnswerViewProps {
  questionType: string;
  options?: Record<string, OptionValue> | null;
  correctAnswer?: string | null;
  compact?: boolean;
}

/**
 * Hiển thị phần phương án / ý / đáp án của một câu hỏi theo đúng loại:
 * - Trắc nghiệm: A, B, C, D (tô xanh đáp án đúng)
 * - Đúng/Sai: 4 ý a), b), c), d) kèm nhãn Đúng/Sai của từng ý
 * - Trả lời ngắn: ô đáp án
 */
export function QuestionAnswerView({
  questionType,
  options,
  correctAnswer,
  compact = false,
}: QuestionAnswerViewProps) {
  const text = compact ? 'text-xs' : 'text-sm';

  if (isShortAnswer(questionType)) {
    return (
      <div className={`mt-2 ${text} text-slate-600`}>
        <span className="font-semibold">Đáp án:</span>{' '}
        {correctAnswer ? (
          <span className="rounded bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
            {correctAnswer}
          </span>
        ) : (
          <span className="italic text-slate-400">chưa có</span>
        )}
      </div>
    );
  }

  if (!options) return null;

  if (isTrueFalse(questionType)) {
    const answers = parseTrueFalseAnswer(correctAnswer);
    return (
      <div className="mt-2 divide-y divide-slate-100 rounded-md border border-slate-200">
        {OPTION_KEYS.map((key) => {
          const opt = options[key] ?? options[key.toLowerCase()];
          if (!opt) return null;
          const value = answers[key];
          return (
            <div key={key} className={`flex items-start gap-2 px-3 py-1.5 ${text}`}>
              <span className="w-5 shrink-0 font-semibold text-slate-500">
                {STATEMENT_LABEL[key]})
              </span>
              <div className="flex-1 text-slate-700">
                <MixedContent content={opt.content ?? ''} />
                {optionImage(opt) && (
                  <img
                    src={optionImage(opt) ?? undefined}
                    alt={`Hình ý ${STATEMENT_LABEL[key]}`}
                    className="mt-1 max-h-24 rounded border border-slate-100"
                  />
                )}
              </div>
              <span
                className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-bold ${
                  value === true
                    ? 'bg-emerald-50 text-emerald-700'
                    : value === false
                      ? 'bg-rose-50 text-rose-700'
                      : 'bg-slate-50 text-slate-400'
                }`}
              >
                {value === true ? 'Đúng' : value === false ? 'Sai' : '—'}
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-1 pl-2">
      {OPTION_KEYS.map((key) => {
        const opt = options[key] ?? options[key.toLowerCase()];
        if (!opt) return null;
        const isCorrect = correctAnswer?.trim().toUpperCase() === key;
        return (
          <div
            key={key}
            className={`rounded px-2 py-0.5 ${text} ${
              isCorrect ? 'bg-emerald-50 text-emerald-800' : 'text-slate-600'
            }`}
          >
            <span className="font-semibold">{key}.</span>{' '}
            <MixedContent content={opt.content ?? ''} />
            {optionImage(opt) && (
              <img
                src={optionImage(opt) ?? undefined}
                alt={`Hình ${key}`}
                className="mt-1 inline-block h-16 rounded border border-slate-100"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
