import { memo } from 'react';
import { Check, Minus, X } from 'lucide-react';
import { MixedContent } from '@/components/ui/MixedContent';
import { ContentRenderer } from '@/features/examroom/components/ContentRenderer';
import type { ExamOption, ReviewQuestion } from '@/Models/studentExam.model';
import { cn } from '@/lib/utils';
import {
  STATEMENT_LABEL,
  parseTrueFalseAnswer,
  type OptionKey,
} from '@/utils/questionAnswer';
import { formatScore } from '@/utils/score';
import { isShortAnswer, isTrueFalse } from '../examLayout';

/**
 * Một câu khi xem lại bài đã chấm: câu trả lời của học sinh, đáp án đúng,
 * điểm (nếu được công bố) và lời giải. Đúng tô màu mực, sai tô màu bút đỏ.
 */
export const ReviewQuestionCard = memo(function ReviewQuestionCard({
  question,
}: {
  question: ReviewQuestion;
}) {
  const titleId = `review-${question.id}-title`;
  return (
    <article
      aria-labelledby={titleId}
      className="border-ink/10 rounded-2xl border bg-white p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <h3 id={titleId} className="font-display text-ink font-bold">
          Câu {question.number}
        </h3>
        <Verdict question={question} />
      </div>
      <div className="text-graphite math-scroll mt-1 leading-relaxed">
        <ContentRenderer
          content={question.content}
          imageUrl={question.imageUrl}
        />
      </div>

      <div className="mt-4">
        {isShortAnswer(question.questionType) || !question.options ? (
          <ShortAnswerReview question={question} />
        ) : isTrueFalse(question.questionType) ? (
          <TrueFalseReview question={question} options={question.options} />
        ) : (
          <ChoiceReview question={question} options={question.options} />
        )}
      </div>

      {question.explanation && (
        <details className="border-ink/10 mt-4 border-t pt-3">
          <summary className="text-ink focus-visible:ring-ink/40 w-fit cursor-pointer rounded text-sm font-semibold outline-none focus-visible:ring-2">
            Lời giải
          </summary>
          <div className="text-graphite/85 math-scroll mt-2 text-sm leading-relaxed">
            <ContentRenderer content={question.explanation} block />
          </div>
        </details>
      )}
    </article>
  );
});

type Tone = 'right' | 'wrong' | 'blank';

function toneOf(question: ReviewQuestion): Tone {
  if (!question.answer) return 'blank';
  if (question.isCorrect) return 'right';
  return 'wrong';
}

const toneClass: Record<Tone, string> = {
  right: 'bg-ink/10 text-ink',
  wrong: 'bg-pen/10 text-pen',
  blank: 'bg-graphite/10 text-graphite/70',
};

function Verdict({ question }: { question: ReviewQuestion }) {
  const tone = toneOf(question);
  const partial =
    isTrueFalse(question.questionType) &&
    question.totalParts !== null &&
    question.correctParts !== null;
  const text = partial
    ? `${question.correctParts}/${question.totalParts} ý đúng`
    : tone === 'right'
      ? 'Đúng'
      : tone === 'wrong'
        ? 'Sai'
        : 'Bỏ trống';
  const Icon = tone === 'right' ? Check : tone === 'wrong' ? X : Minus;

  return (
    <p className="flex items-center gap-2 text-sm">
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold',
          // Đúng/Sai được một phần điểm: tô màu theo có điểm hay không.
          partial && tone === 'wrong' && (question.score ?? 0) > 0
            ? 'bg-sheet text-graphite'
            : toneClass[tone]
        )}
      >
        <Icon className="size-3.5" aria-hidden="true" />
        {text}
      </span>
      {question.score !== null && question.maxScore !== null && (
        <span className="text-graphite/70 tabular-nums">
          {formatScore(question.score)}/{formatScore(question.maxScore)} điểm
        </span>
      )}
    </p>
  );
}

function OptionContent({ option, alt }: { option: ExamOption; alt: string }) {
  return (
    <span className="text-graphite math-scroll min-w-0 flex-1 pt-0.5 leading-relaxed">
      <MixedContent content={option.content} className="whitespace-pre-line" />
      {option.imageUrl && (
        <img
          src={option.imageUrl}
          alt={alt}
          className="border-ink/10 mt-1.5 max-h-40 rounded border"
        />
      )}
    </span>
  );
}

function ChoiceReview({
  question,
  options,
}: {
  question: ReviewQuestion;
  options: Record<string, ExamOption>;
}) {
  const keys = Object.keys(options).sort();
  return (
    <ul className="grid gap-2 sm:grid-cols-2">
      {keys.map((key) => {
        const correct = key === question.correctAnswer;
        const chosen = key === question.answer;
        const note = correct
          ? chosen
            ? 'Bạn chọn, đúng'
            : 'Đáp án đúng'
          : chosen
            ? 'Bạn chọn, sai'
            : null;
        return (
          <li
            key={key}
            className={cn(
              'flex items-start gap-3 rounded-xl border px-3 py-2.5',
              correct
                ? 'border-ink bg-ink/5'
                : chosen
                  ? 'border-pen/60 bg-pen/5'
                  : 'border-ink/10'
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold',
                correct
                  ? 'border-ink bg-ink text-white'
                  : chosen
                    ? 'border-pen bg-pen text-white'
                    : 'border-ink/25 text-graphite/70'
              )}
            >
              {key}
            </span>
            <span className="sr-only">Phương án {key}: </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <OptionContent
                option={options[key]}
                alt={`Hình phương án ${key}`}
              />
              {note && (
                <span
                  className={cn(
                    'text-xs font-semibold',
                    correct ? 'text-ink' : 'text-pen'
                  )}
                >
                  {note}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const verdictText = (value: boolean | undefined) =>
  value === undefined ? 'Bỏ trống' : value ? 'Đúng' : 'Sai';

function TrueFalseReview({
  question,
  options,
}: {
  question: ReviewQuestion;
  options: Record<string, ExamOption>;
}) {
  const keys = Object.keys(options).sort() as OptionKey[];
  const given = parseTrueFalseAnswer(question.answer);
  const expected = parseTrueFalseAnswer(question.correctAnswer);

  return (
    <div className="border-ink/10 overflow-hidden rounded-xl border">
      <table className="w-full text-sm">
        <thead className="bg-sheet/70 text-graphite/65 text-xs">
          <tr>
            <th scope="col" className="px-3 py-2 text-left font-medium">
              Ý
            </th>
            <th
              scope="col"
              className="w-[5.5rem] px-2 py-2 text-left font-medium sm:w-24"
            >
              Bạn chọn
            </th>
            <th
              scope="col"
              className="w-16 px-2 py-2 text-left font-medium sm:w-20 sm:px-3"
            >
              Đáp án
            </th>
          </tr>
        </thead>
        <tbody className="divide-ink/10 divide-y">
          {keys.map((key) => {
            const statement = STATEMENT_LABEL[key] ?? key.toLowerCase();
            const mine = given[key];
            const right = expected[key];
            const ok = mine !== undefined && mine === right;
            return (
              <tr key={key} className="align-top">
                <td className="px-3 py-2.5">
                  <div className="flex gap-2">
                    <span className="text-graphite/60 w-5 shrink-0 pt-0.5 font-semibold">
                      {statement})
                    </span>
                    <OptionContent
                      option={options[key]}
                      alt={`Hình ý ${statement}`}
                    />
                  </div>
                </td>
                <td
                  className={cn(
                    'px-2 py-2.5 font-semibold whitespace-nowrap',
                    mine === undefined
                      ? 'text-graphite/50'
                      : ok
                        ? 'text-ink'
                        : 'text-pen'
                  )}
                >
                  <span className="inline-flex items-center gap-1 pt-0.5">
                    {mine === undefined ? (
                      <Minus className="size-3.5" aria-hidden="true" />
                    ) : ok ? (
                      <Check className="size-3.5" aria-hidden="true" />
                    ) : (
                      <X className="size-3.5" aria-hidden="true" />
                    )}
                    {verdictText(mine)}
                  </span>
                </td>
                <td className="text-graphite px-2 py-2.5 pt-3 font-semibold whitespace-nowrap sm:px-3">
                  {right === undefined ? '—' : verdictText(right)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ShortAnswerReview({ question }: { question: ReviewQuestion }) {
  const tone = toneOf(question);
  return (
    <dl className="grid gap-2 text-sm sm:grid-cols-2">
      <div
        className={cn(
          'rounded-xl border px-3 py-2.5',
          tone === 'right'
            ? 'border-ink bg-ink/5'
            : tone === 'wrong'
              ? 'border-pen/60 bg-pen/5'
              : 'border-ink/10'
        )}
      >
        <dt className="text-graphite/65 text-xs font-medium">Bạn trả lời</dt>
        <dd
          className={cn(
            'mt-0.5 font-semibold tabular-nums',
            tone === 'right'
              ? 'text-ink'
              : tone === 'wrong'
                ? 'text-pen'
                : 'text-graphite/50'
          )}
        >
          {question.answer ?? 'Bỏ trống'}
        </dd>
      </div>
      <div className="border-ink/10 rounded-xl border px-3 py-2.5">
        <dt className="text-graphite/65 text-xs font-medium">Đáp án</dt>
        <dd className="text-graphite mt-0.5 font-semibold tabular-nums">
          {question.correctAnswer ?? '—'}
        </dd>
      </div>
    </dl>
  );
}
