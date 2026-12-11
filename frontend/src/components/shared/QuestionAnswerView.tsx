import { MixedContent } from '@/components/ui/MixedContent';
import { cn } from '@/lib/utils';
import {
  OPTION_KEYS,
  STATEMENT_LABEL,
  isShortAnswer,
  isTrueFalse,
  parseTrueFalseAnswer,
} from '@/utils/questionAnswer';

// Câu từ bản trích xuất PDF dùng imageUrl, câu lưu trong ngân hàng dùng image_url.
type OptionValue = {
  content?: string;
  imageUrl?: string | null;
  image_url?: string | null;
};
const optionImage = (opt: OptionValue) => opt.imageUrl ?? opt.image_url ?? null;

interface QuestionAnswerViewProps {
  questionType: string;
  options?: Record<string, OptionValue> | null;
  correctAnswer?: string | null;
  compact?: boolean;
}

/**
 * Hiển thị phần phương án / ý / đáp án của một câu hỏi theo đúng loại:
 * - Trắc nghiệm: A, B, C, D trong ô tròn; ô của đáp án đúng được tô kín
 * - Đúng/Sai: 4 ý a), b), c), d) kèm nhãn Đúng/Sai của từng ý
 * - Trả lời ngắn: đáp án đúng
 */
export function QuestionAnswerView({
  questionType,
  options,
  correctAnswer,
  compact = false,
}: QuestionAnswerViewProps) {
  const text = compact ? 'text-[13px]' : 'text-sm';

  if (isShortAnswer(questionType)) {
    return (
      <p className={cn('text-graphite/70 mt-3', text)}>
        Đáp án:{' '}
        {correctAnswer ? (
          <span className="bg-ink/10 text-ink rounded-md px-2 py-0.5 font-semibold">
            {correctAnswer}
          </span>
        ) : (
          <span className="text-graphite/50">chưa có</span>
        )}
      </p>
    );
  }

  if (!options) return null;

  if (isTrueFalse(questionType)) {
    const answers = parseTrueFalseAnswer(correctAnswer);
    return (
      <ul className="border-ink/10 divide-ink/10 mt-3 divide-y rounded-lg border">
        {OPTION_KEYS.map((key) => {
          const opt = options[key] ?? options[key.toLowerCase()];
          if (!opt) return null;
          const value = answers[key];
          return (
            <li
              key={key}
              className={cn('flex items-start gap-2 px-3 py-2', text)}
            >
              <span className="text-graphite/60 w-5 shrink-0 font-semibold">
                {STATEMENT_LABEL[key]})
              </span>
              <div className="text-graphite math-scroll min-w-0 flex-1">
                <MixedContent content={opt.content ?? ''} />
                {optionImage(opt) && (
                  <img
                    src={optionImage(opt) ?? undefined}
                    alt={`Hình ý ${STATEMENT_LABEL[key]}`}
                    className="border-ink/10 mt-1 max-h-24 rounded border"
                  />
                )}
              </div>
              <span
                className={cn(
                  'shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold',
                  value === true && 'bg-ink text-white',
                  value === false && 'bg-graphite/10 text-graphite',
                  value === undefined && 'text-graphite/50'
                )}
              >
                {value === true
                  ? 'Đúng'
                  : value === false
                    ? 'Sai'
                    : 'Chưa chọn'}
              </span>
            </li>
          );
        })}
      </ul>
    );
  }

  const correctKey = correctAnswer?.trim().toUpperCase();

  return (
    <ul className="mt-3 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
      {OPTION_KEYS.map((key) => {
        const opt = options[key] ?? options[key.toLowerCase()];
        if (!opt) return null;
        const isCorrect = correctKey === key;
        return (
          <li key={key} className={cn('flex items-start gap-2', text)}>
            <span
              aria-hidden="true"
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                isCorrect
                  ? 'border-ink bg-ink text-white'
                  : 'border-ink/25 text-graphite/70'
              )}
            >
              {key}
            </span>
            <div
              className={cn(
                'math-scroll min-w-0 flex-1 pt-0.5',
                isCorrect ? 'text-graphite font-medium' : 'text-graphite/80'
              )}
            >
              <span className="sr-only">
                {key}
                {isCorrect ? ' (đáp án đúng)' : ''}:{' '}
              </span>
              <MixedContent content={opt.content ?? ''} />
              {optionImage(opt) && (
                <img
                  src={optionImage(opt) ?? undefined}
                  alt={`Hình phương án ${key}`}
                  className="border-ink/10 mt-1 block h-16 rounded border"
                />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
