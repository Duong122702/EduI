import { useId, useState } from 'react';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { MixedContent } from '@/components/ui/MixedContent';
import { Segmented } from '@/components/ui/Segmented';
import { QuestionAnswerView } from '@/components/shared/QuestionAnswerView';
import type { ExtractedQuestion } from '@/api/exam/extractExamPdf.api';
import { cn } from '@/lib/utils';
import {
  OPTION_KEYS,
  QUESTION_TYPE,
  QUESTION_TYPE_LIST,
  STATEMENT_LABEL,
  isAnswerMissing,
  isShortAnswer,
  isTrueFalse,
  parseTrueFalseAnswer,
  serializeTrueFalseAnswer,
  type OptionKey,
} from '@/utils/questionAnswer';
import { AlertCircle, BookOpenText, Check, Pencil } from 'lucide-react';

interface EditableQuestionCardProps {
  question: ExtractedQuestion;
  /** Nhãn hiển thị, VD "Câu 3" hoặc "Đoạn văn chung". */
  label: string;
  /** Số câu con (chỉ dùng cho đoạn văn chung). */
  childCount?: number;
  isChild?: boolean;
  /** id của thẻ, để danh sách cuộn tới câu cần xem lại. */
  anchorId?: string;
  onSave: (updated: ExtractedQuestion) => void;
}

const DEFAULT_SCORE: Record<string, number> = {
  [QUESTION_TYPE.MULTIPLE_CHOICE]: 0.25,
  [QUESTION_TYPE.TRUE_FALSE]: 1,
  [QUESTION_TYPE.SHORT_ANSWER]: 0.25,
};

const TYPE_OPTIONS = QUESTION_TYPE_LIST.map((t) => ({ value: t, label: t }));
const TRUE_FALSE_OPTIONS = [
  { value: 'TRUE', label: 'Đúng' },
  { value: 'FALSE', label: 'Sai' },
];

const emptyOptions = () =>
  Object.fromEntries(
    OPTION_KEYS.map((k) => [k, { content: '', imageUrl: null }])
  ) as NonNullable<ExtractedQuestion['options']>;

/** Đổi loại câu: chuẩn hoá lại options/đáp án/điểm cho hợp với loại mới. */
function changeType(q: ExtractedQuestion, type: string): ExtractedQuestion {
  if (type === q.questionType) return q;
  return {
    ...q,
    questionType: type,
    options: isShortAnswer(type) ? null : (q.options ?? emptyOptions()),
    correctAnswer: '',
    scoreWeight: DEFAULT_SCORE[type] ?? q.scoreWeight,
  };
}

const labelClass = 'text-graphite mb-1.5 block text-sm font-medium';
const inputClass =
  'border-ink/15 focus-visible:border-ink/40 focus-visible:ring-ink/15 rounded-lg bg-white text-sm';
const textareaClass =
  'border-ink/15 focus-visible:border-ink/40 focus-visible:ring-ink/15 text-graphite w-full rounded-lg border bg-white px-3 py-2 text-sm leading-relaxed outline-none focus-visible:ring-[3px]';

export function EditableQuestionCard({
  question,
  label,
  childCount,
  isChild = false,
  anchorId,
  onSave,
}: EditableQuestionCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<ExtractedQuestion>(question);
  const isPassage = question.isPassage;
  const uid = useId();

  const startEdit = () => {
    setDraft({ ...question });
    setIsEditing(true);
  };

  const save = () => {
    onSave(draft);
    setIsEditing(false);
  };

  const updateOption = (key: OptionKey, content: string) => {
    const current = draft.options ?? emptyOptions();
    setDraft({
      ...draft,
      options: { ...current, [key]: { ...current[key], content } },
    });
  };

  const setTrueFalse = (key: OptionKey, value: boolean) => {
    const answers = parseTrueFalseAnswer(draft.correctAnswer);
    answers[key] = value;
    setDraft({ ...draft, correctAnswer: serializeTrueFalseAnswer(answers) });
  };

  // Câu con nối với đoạn văn bằng một đường dọc bên trái.
  const childClass = isChild
    ? 'relative ml-5 sm:ml-8 before:absolute before:inset-y-0 before:-left-3 before:w-px before:bg-ink/20 sm:before:-left-4'
    : '';

  // ---------------- CHẾ ĐỘ SỬA ----------------
  if (isEditing) {
    const tfAnswers = parseTrueFalseAnswer(draft.correctAnswer);
    const correctKey = draft.correctAnswer.trim().toUpperCase();

    return (
      <article
        id={anchorId}
        aria-label={`Sửa ${label}`}
        className={cn(
          'border-ink/40 ring-ink/5 scroll-mt-4 rounded-xl border bg-white p-4 ring-4',
          childClass
        )}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h4 className="text-graphite font-semibold">Sửa {label}</h4>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="text-graphite/70"
              onClick={() => setIsEditing(false)}
            >
              Hủy
            </Button>
            <Button
              size="sm"
              className="bg-ink hover:bg-ink/90 text-white"
              onClick={save}
            >
              <Check />
              Xong
            </Button>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor={`${uid}-content`} className={labelClass}>
              {isPassage
                ? 'Đoạn văn chung'
                : isTrueFalse(draft.questionType)
                  ? 'Phần dẫn'
                  : 'Đề bài'}
            </label>
            <textarea
              id={`${uid}-content`}
              className={textareaClass}
              rows={isPassage ? 5 : 3}
              value={draft.content}
              onChange={(e) => setDraft({ ...draft, content: e.target.value })}
            />
          </div>

          {!isPassage && (
            <>
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
                <div>
                  <span id={`${uid}-type`} className={labelClass}>
                    Dạng câu hỏi
                  </span>
                  <Segmented
                    aria-labelledby={`${uid}-type`}
                    options={TYPE_OPTIONS}
                    value={draft.questionType}
                    onChange={(v) => setDraft(changeType(draft, v))}
                  />
                </div>
                <div>
                  <label htmlFor={`${uid}-score`} className={labelClass}>
                    Điểm{isTrueFalse(draft.questionType) && ' cả câu'}
                  </label>
                  <Input
                    id={`${uid}-score`}
                    type="number"
                    step="0.25"
                    min="0"
                    className={cn(inputClass, 'h-11')}
                    value={draft.scoreWeight}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        scoreWeight: parseFloat(e.target.value) || 0,
                      })
                    }
                  />
                </div>
              </div>

              {draft.questionType === QUESTION_TYPE.MULTIPLE_CHOICE && (
                <div>
                  <span id={`${uid}-options`} className={labelClass}>
                    Các phương án
                  </span>
                  <p className="text-graphite/60 -mt-1 mb-2 text-xs">
                    Tô vào chữ cái của phương án đúng.
                  </p>
                  <RadioGroupPrimitive.Root
                    aria-labelledby={`${uid}-options`}
                    value={correctKey}
                    onValueChange={(key) =>
                      setDraft({ ...draft, correctAnswer: key })
                    }
                    className="space-y-2"
                  >
                    {OPTION_KEYS.map((key) => (
                      <div
                        key={key}
                        className={cn(
                          'flex items-center gap-2 rounded-lg border p-1.5',
                          correctKey === key
                            ? 'border-ink/40 bg-ink/5'
                            : 'border-ink/10'
                        )}
                      >
                        <RadioGroupPrimitive.Item
                          value={key}
                          aria-label={`Phương án ${key} là đáp án đúng`}
                          className="border-ink/30 text-ink hover:border-ink/60 focus-visible:ring-ink/40 data-[state=checked]:border-ink data-[state=checked]:bg-ink flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-offset-1 data-[state=checked]:text-white"
                        >
                          {key}
                        </RadioGroupPrimitive.Item>
                        <Input
                          aria-label={`Nội dung phương án ${key}`}
                          className="focus-visible:border-ink/40 focus-visible:ring-ink/15 h-8 flex-1 rounded-md border-transparent bg-transparent text-sm shadow-none focus-visible:bg-white"
                          value={draft.options?.[key]?.content ?? ''}
                          onChange={(e) => updateOption(key, e.target.value)}
                        />
                      </div>
                    ))}
                  </RadioGroupPrimitive.Root>
                </div>
              )}

              {isTrueFalse(draft.questionType) && (
                <div>
                  <span className={labelClass}>Bốn ý cần xét</span>
                  <div className="space-y-2">
                    {OPTION_KEYS.map((key) => {
                      const v = tfAnswers[key];
                      return (
                        <div
                          key={key}
                          className="border-ink/10 flex items-center gap-2 rounded-lg border p-1.5"
                        >
                          <span className="text-graphite w-7 shrink-0 text-center text-sm font-semibold">
                            {STATEMENT_LABEL[key]})
                          </span>
                          <Input
                            aria-label={`Nội dung ý ${STATEMENT_LABEL[key]}`}
                            className="focus-visible:border-ink/40 focus-visible:ring-ink/15 h-8 min-w-0 flex-1 rounded-md border-transparent bg-transparent text-sm shadow-none focus-visible:bg-white"
                            value={draft.options?.[key]?.content ?? ''}
                            onChange={(e) => updateOption(key, e.target.value)}
                          />
                          <Segmented
                            aria-label={`Ý ${STATEMENT_LABEL[key]}: Đúng hay Sai`}
                            options={TRUE_FALSE_OPTIONS}
                            value={v === undefined ? '' : v ? 'TRUE' : 'FALSE'}
                            onChange={(val) =>
                              setTrueFalse(key, val === 'TRUE')
                            }
                            className="w-28 shrink-0 rounded-lg p-0.5"
                            itemClassName="rounded-md px-2 py-1 data-[state=checked]:bg-ink data-[state=checked]:text-white"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {isShortAnswer(draft.questionType) && (
                <div>
                  <label htmlFor={`${uid}-answer`} className={labelClass}>
                    Đáp án đúng
                  </label>
                  <Input
                    id={`${uid}-answer`}
                    className={cn(inputClass, 'h-10')}
                    value={draft.correctAnswer}
                    onChange={(e) =>
                      setDraft({ ...draft, correctAnswer: e.target.value })
                    }
                  />
                </div>
              )}

              <div>
                <label htmlFor={`${uid}-explanation`} className={labelClass}>
                  Lời giải{' '}
                  <span className="text-graphite/50 font-normal">
                    (không bắt buộc)
                  </span>
                </label>
                <textarea
                  id={`${uid}-explanation`}
                  className={textareaClass}
                  rows={2}
                  value={draft.explanation ?? ''}
                  onChange={(e) =>
                    setDraft({ ...draft, explanation: e.target.value || null })
                  }
                />
              </div>
            </>
          )}
        </div>
      </article>
    );
  }

  // ---------------- CHẾ ĐỘ XEM ----------------
  const missingAnswer = isAnswerMissing(question);

  return (
    <article
      id={anchorId}
      tabIndex={-1}
      aria-label={label}
      className={cn(
        'focus-visible:ring-ink/30 scroll-mt-4 rounded-xl border p-4 outline-none focus-visible:ring-2',
        isPassage ? 'border-ink/15 bg-sheet' : 'bg-white',
        !isPassage && (missingAnswer ? 'border-pen/35' : 'border-ink/10'),
        childClass
      )}
    >
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        {isPassage ? (
          <p className="text-ink flex items-center gap-1.5 text-sm font-semibold">
            <BookOpenText aria-hidden="true" className="size-4" />
            {label}
            {childCount !== undefined && (
              <span className="text-graphite/60 font-normal">
                , dùng cho {childCount} câu
              </span>
            )}
          </p>
        ) : (
          <>
            <span className="text-graphite text-sm font-semibold">{label}</span>
            <span className="text-graphite/60 text-sm">
              {question.questionType}
              {question.scoreWeight > 0 && `, ${question.scoreWeight} điểm`}
            </span>
            {missingAnswer && (
              <span className="text-pen bg-pen/5 flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium">
                <AlertCircle aria-hidden="true" className="size-3.5" />
                Chưa có đáp án
              </span>
            )}
          </>
        )}
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Sửa ${label}`}
          className="text-graphite/60 hover:text-ink -my-1 -mr-2 ml-auto"
          onClick={startEdit}
        >
          <Pencil />
          Sửa
        </Button>
      </div>

      <div className="text-graphite math-scroll text-sm leading-relaxed whitespace-pre-line">
        <MixedContent content={question.content} />
      </div>
      {question.imageUrl && (
        <img
          src={question.imageUrl}
          alt={`Hình của ${label.toLowerCase()}`}
          className="border-ink/10 mt-2 max-h-48 rounded-lg border"
        />
      )}

      {!isPassage && (
        <QuestionAnswerView
          questionType={question.questionType}
          options={question.options}
          correctAnswer={question.correctAnswer}
          compact
        />
      )}

      {question.explanation && (
        <div className="bg-sheet text-graphite/80 math-scroll mt-3 rounded-lg px-3 py-2 text-[13px] leading-relaxed">
          <span className="text-graphite font-medium">Lời giải: </span>
          <MixedContent content={question.explanation} />
        </div>
      )}
    </article>
  );
}
