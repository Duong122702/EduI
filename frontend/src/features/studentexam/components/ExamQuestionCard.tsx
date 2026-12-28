import { memo } from 'react';
import { MixedContent } from '@/components/ui/MixedContent';
import { ContentRenderer } from '@/features/examroom/components/ContentRenderer';
import type { ExamOption, ExamQuestion } from '@/Models/studentExam.model';
import { cn } from '@/lib/utils';
import {
  STATEMENT_LABEL,
  parseTrueFalseAnswer,
  serializeTrueFalseAnswer,
  type OptionKey,
  type TrueFalseAnswer,
} from '@/utils/questionAnswer';
import {
  SHORT_ANSWER_MAX,
  isShortAnswer,
  isTrueFalse,
  passageScope,
} from '../examLayout';

interface ExamQuestionCardProps {
  question: ExamQuestion;
  /** Toàn bộ đề: để ghi "Đọc đoạn văn sau và trả lời các câu 3–5". */
  allQuestions: ExamQuestion[];
  answer: string | undefined;
  disabled?: boolean;
  onAnswer: (questionId: string, answer: string | null) => void;
}

const clearClass =
  'text-graphite/60 hover:text-pen focus-visible:ring-ink/40 rounded px-1 text-xs font-medium underline-offset-2 outline-none hover:underline focus-visible:ring-2';

/**
 * Một câu trên đề thi. Bọc memo: đồng hồ đếm ngược và câu khác thay đổi thì
 * câu này không vẽ lại (công thức KaTeX vẽ khá nặng).
 */
export const ExamQuestionCard = memo(function ExamQuestionCard({
  question,
  allQuestions,
  answer,
  disabled = false,
  onAnswer,
}: ExamQuestionCardProps) {
  if (question.isPassage) {
    const scope = passageScope(question, allQuestions);
    return (
      <article
        id={`q-${question.id}`}
        className="border-ink/15 bg-sheet/70 scroll-mt-32 rounded-2xl border border-dashed p-5"
      >
        {scope && (
          <p className="text-ink mb-2 text-xs font-semibold tracking-wide uppercase">
            Đọc đoạn văn sau và trả lời {scope}
          </p>
        )}
        <div className="text-graphite math-scroll leading-relaxed">
          <ContentRenderer
            content={question.content}
            imageUrl={question.imageUrl}
            block
          />
        </div>
      </article>
    );
  }

  const label = `Câu ${question.number}`;
  return (
    <article
      id={`q-${question.id}`}
      aria-labelledby={`q-${question.id}-title`}
      className="border-ink/10 scroll-mt-32 rounded-2xl border bg-white p-5"
    >
      <div className="text-graphite math-scroll leading-relaxed">
        <h3
          id={`q-${question.id}-title`}
          className="font-display text-ink mr-1.5 inline font-bold"
        >
          {label}.
        </h3>
        <ContentRenderer
          content={question.content}
          imageUrl={question.imageUrl}
        />
      </div>

      <div className="mt-4">
        {isShortAnswer(question.questionType) || !question.options ? (
          <ShortAnswerInput
            question={question}
            label={label}
            answer={answer}
            disabled={disabled}
            onAnswer={onAnswer}
          />
        ) : isTrueFalse(question.questionType) ? (
          <TrueFalseInput
            question={question}
            options={question.options}
            label={label}
            answer={answer}
            disabled={disabled}
            onAnswer={onAnswer}
          />
        ) : (
          <ChoiceInput
            question={question}
            options={question.options}
            label={label}
            answer={answer}
            disabled={disabled}
            onAnswer={onAnswer}
          />
        )}
      </div>
    </article>
  );
});

interface InputProps {
  question: ExamQuestion;
  label: string;
  answer: string | undefined;
  disabled: boolean;
  onAnswer: (questionId: string, answer: string | null) => void;
}

function OptionContent({ option, alt }: { option: ExamOption; alt: string }) {
  return (
    <span className="text-graphite math-scroll min-w-0 flex-1 pt-0.5 leading-relaxed">
      {/* Giống phần phương án giáo viên xem (QuestionAnswerView). */}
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

function ChoiceInput({
  question,
  options,
  label,
  answer,
  disabled,
  onAnswer,
}: InputProps & { options: Record<string, ExamOption> }) {
  const keys = Object.keys(options).sort();
  return (
    <fieldset disabled={disabled}>
      <legend className="sr-only">Chọn phương án cho {label}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {keys.map((key) => {
          const selected = answer === key;
          return (
            <label
              key={key}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 transition-colors',
                'has-[:focus-visible]:ring-ink/40 has-[:focus-visible]:ring-2',
                selected
                  ? 'border-ink bg-ink/5'
                  : 'border-ink/10 hover:border-ink/30 hover:bg-sheet/60',
                disabled && 'cursor-not-allowed opacity-70'
              )}
            >
              <input
                type="radio"
                name={`answer-${question.id}`}
                value={key}
                checked={selected}
                onChange={() => onAnswer(question.id, key)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold transition-colors',
                  selected
                    ? 'border-ink bg-ink text-white'
                    : 'border-ink/25 text-graphite/80'
                )}
              >
                {key}
              </span>
              <span className="sr-only">Phương án {key}: </span>
              <OptionContent
                option={options[key]}
                alt={`Hình phương án ${key}`}
              />
            </label>
          );
        })}
      </div>
      {answer && !disabled && (
        <div className="mt-2 text-right">
          <button
            type="button"
            className={clearClass}
            onClick={() => onAnswer(question.id, null)}
          >
            Bỏ chọn
          </button>
        </div>
      )}
    </fieldset>
  );
}

function TrueFalseInput({
  question,
  options,
  label,
  answer,
  disabled,
  onAnswer,
}: InputProps & { options: Record<string, ExamOption> }) {
  const keys = Object.keys(options).sort() as OptionKey[];
  const chosen = parseTrueFalseAnswer(answer);

  const choose = (key: OptionKey, value: boolean) => {
    const next: TrueFalseAnswer = { ...chosen, [key]: value };
    onAnswer(question.id, serializeTrueFalseAnswer(next) || null);
  };

  return (
    <div>
      <ul className="border-ink/10 divide-ink/10 divide-y rounded-xl border">
        {keys.map((key) => {
          const statement = STATEMENT_LABEL[key] ?? key.toLowerCase();
          const value = chosen[key];
          return (
            <li
              key={key}
              className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-start sm:gap-4"
            >
              <div className="flex min-w-0 flex-1 gap-2">
                <span className="text-graphite/60 w-5 shrink-0 pt-0.5 font-semibold">
                  {statement})
                </span>
                <OptionContent
                  option={options[key]}
                  alt={`Hình ý ${statement}`}
                />
              </div>
              <fieldset
                disabled={disabled}
                className="border-ink/15 flex shrink-0 self-end rounded-full border p-0.5 sm:self-start"
              >
                <legend className="sr-only">
                  {label}, ý {statement}
                </legend>
                {[
                  { v: true, text: 'Đúng' },
                  { v: false, text: 'Sai' },
                ].map(({ v, text }) => {
                  const selected = value === v;
                  return (
                    <label
                      key={text}
                      className={cn(
                        'cursor-pointer rounded-full px-3.5 py-1 text-sm font-medium transition-colors',
                        'has-[:focus-visible]:ring-ink/40 has-[:focus-visible]:ring-2',
                        selected
                          ? v
                            ? 'bg-ink text-white'
                            : 'bg-graphite text-white'
                          : 'text-graphite/70 hover:bg-sheet',
                        disabled && 'cursor-not-allowed'
                      )}
                    >
                      <input
                        type="radio"
                        name={`answer-${question.id}-${key}`}
                        checked={selected}
                        onChange={() => choose(key, v)}
                        className="sr-only"
                      />
                      {text}
                    </label>
                  );
                })}
              </fieldset>
            </li>
          );
        })}
      </ul>
      {answer && !disabled && (
        <div className="mt-2 text-right">
          <button
            type="button"
            className={clearClass}
            onClick={() => onAnswer(question.id, null)}
          >
            Bỏ chọn cả câu
          </button>
        </div>
      )}
    </div>
  );
}

function ShortAnswerInput({
  question,
  label,
  answer,
  disabled,
  onAnswer,
}: InputProps) {
  const inputId = `answer-${question.id}`;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label htmlFor={inputId} className="text-graphite/70 text-sm font-medium">
        Đáp án
      </label>
      <input
        id={inputId}
        type="text"
        autoComplete="off"
        spellCheck={false}
        maxLength={SHORT_ANSWER_MAX}
        value={answer ?? ''}
        disabled={disabled}
        aria-label={`Đáp án ${label}`}
        placeholder="Nhập đáp án"
        onChange={(e) => onAnswer(question.id, e.target.value)}
        className="border-ink/20 focus:border-ink focus-visible:ring-ink/20 text-graphite h-10 w-48 rounded-xl border bg-white px-3 font-semibold tabular-nums outline-none focus-visible:ring-2 disabled:opacity-70"
      />
    </div>
  );
}
