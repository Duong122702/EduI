import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { MixedContent } from '@/components/ui/MixedContent';
import { QuestionAnswerView } from '@/components/shared/QuestionAnswerView';
import type { ExtractedQuestion } from '@/api/exam/extractExamPdf.api';
import {
  OPTION_KEYS,
  QUESTION_TYPE,
  QUESTION_TYPE_LIST,
  STATEMENT_LABEL,
  isShortAnswer,
  isTrueFalse,
  isTrueFalseAnswerComplete,
  parseTrueFalseAnswer,
  serializeTrueFalseAnswer,
  type OptionKey,
} from '@/utils/questionAnswer';
import { BookOpenText, Pencil, Save, X } from 'lucide-react';

interface EditableQuestionCardProps {
  question: ExtractedQuestion;
  /** Nhãn hiển thị, VD "Câu 3" hoặc "Đoạn văn chung". */
  label: string;
  /** Số câu con (chỉ dùng cho đoạn văn chung). */
  childCount?: number;
  isChild?: boolean;
  onSave: (updated: ExtractedQuestion) => void;
}

const DEFAULT_SCORE: Record<string, number> = {
  [QUESTION_TYPE.MULTIPLE_CHOICE]: 0.25,
  [QUESTION_TYPE.TRUE_FALSE]: 1,
  [QUESTION_TYPE.SHORT_ANSWER]: 0.25,
};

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

const textareaClass =
  'w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none';

export function EditableQuestionCard({
  question,
  label,
  childCount,
  isChild = false,
  onSave,
}: EditableQuestionCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<ExtractedQuestion>(question);
  const isPassage = question.isPassage;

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

  const frameClass = isPassage
    ? 'border-amber-200 bg-amber-50/40'
    : 'border-slate-200 bg-white';
  const indentClass = isChild ? 'ml-6 border-l-4 border-l-amber-300' : '';

  // ---------------- CHẾ ĐỘ SỬA ----------------
  if (isEditing) {
    const tfAnswers = parseTrueFalseAnswer(draft.correctAnswer);
    return (
      <div
        className={`rounded-lg border-2 border-blue-300 bg-blue-50/30 p-4 shadow-sm ${indentClass}`}
      >
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-semibold text-blue-700">
            Đang sửa: {label}
          </span>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-slate-500 hover:text-slate-700"
              onClick={() => setIsEditing(false)}
            >
              <X className="mr-1 h-3 w-3" />
              Hủy
            </Button>
            <Button
              size="sm"
              className="h-7 rounded-md bg-blue-600 px-3 text-xs text-white hover:bg-blue-700"
              onClick={save}
            >
              <Save className="mr-1 h-3 w-3" />
              Lưu
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              {isPassage
                ? 'Đoạn văn chung'
                : isTrueFalse(draft.questionType)
                  ? 'Phần dẫn'
                  : 'Nội dung câu hỏi'}
            </label>
            <textarea
              className={textareaClass}
              rows={isPassage ? 5 : 3}
              value={draft.content}
              onChange={(e) => setDraft({ ...draft, content: e.target.value })}
            />
          </div>

          {!isPassage && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Loại câu hỏi
                  </label>
                  <select
                    className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none"
                    value={draft.questionType}
                    onChange={(e) => setDraft(changeType(draft, e.target.value))}
                  >
                    {QUESTION_TYPE_LIST.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Điểm {isTrueFalse(draft.questionType) && '(cả câu)'}
                  </label>
                  <Input
                    type="number"
                    step="0.25"
                    min="0"
                    className="h-8 text-sm"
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

              {/* Trắc nghiệm: 4 phương án + chọn đáp án đúng */}
              {draft.questionType === QUESTION_TYPE.MULTIPLE_CHOICE && (
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-600">
                    Phương án (chọn ô tròn ở đáp án đúng)
                  </label>
                  {OPTION_KEYS.map((key) => (
                    <div key={key} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`correct-${question.tempId ?? label}`}
                        className="h-4 w-4 accent-emerald-600"
                        checked={draft.correctAnswer.trim().toUpperCase() === key}
                        onChange={() => setDraft({ ...draft, correctAnswer: key })}
                      />
                      <span className="w-5 text-center text-xs font-bold text-slate-500">
                        {key}
                      </span>
                      <Input
                        className="h-8 flex-1 text-sm"
                        value={draft.options?.[key]?.content ?? ''}
                        onChange={(e) => updateOption(key, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Đúng/Sai: 4 ý, mỗi ý chọn Đúng hoặc Sai */}
              {isTrueFalse(draft.questionType) && (
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-600">
                    4 ý và đáp án Đúng/Sai của từng ý
                  </label>
                  {OPTION_KEYS.map((key) => (
                    <div key={key} className="flex items-center gap-2">
                      <span className="w-5 text-center text-xs font-bold text-slate-500">
                        {STATEMENT_LABEL[key]})
                      </span>
                      <Input
                        className="h-8 flex-1 text-sm"
                        value={draft.options?.[key]?.content ?? ''}
                        onChange={(e) => updateOption(key, e.target.value)}
                      />
                      {([true, false] as const).map((value) => {
                        const active = tfAnswers[key] === value;
                        return (
                          <button
                            key={String(value)}
                            type="button"
                            onClick={() => setTrueFalse(key, value)}
                            className={`h-8 rounded-md border px-2 text-xs font-bold transition-colors ${
                              active
                                ? value
                                  ? 'border-emerald-500 bg-emerald-500 text-white'
                                  : 'border-rose-500 bg-rose-500 text-white'
                                : 'border-slate-300 bg-white text-slate-500 hover:bg-slate-50'
                            }`}
                          >
                            {value ? 'Đúng' : 'Sai'}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

              {isShortAnswer(draft.questionType) && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Đáp án
                  </label>
                  <Input
                    className="h-8 text-sm"
                    placeholder="VD: 2,5"
                    value={draft.correctAnswer}
                    onChange={(e) =>
                      setDraft({ ...draft, correctAnswer: e.target.value })
                    }
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Giải thích (tùy chọn)
                </label>
                <textarea
                  className={textareaClass}
                  rows={2}
                  placeholder="Lời giải hoặc giải thích..."
                  value={draft.explanation ?? ''}
                  onChange={(e) =>
                    setDraft({ ...draft, explanation: e.target.value || null })
                  }
                />
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // ---------------- CHẾ ĐỘ XEM ----------------
  const missingAnswer =
    !isPassage &&
    (isTrueFalse(question.questionType)
      ? !isTrueFalseAnswerComplete(question.correctAnswer)
      : !question.correctAnswer);

  return (
    <div
      className={`group rounded-lg border p-4 shadow-sm ${frameClass} ${indentClass}`}
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {isPassage ? (
          <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
            <BookOpenText className="h-3.5 w-3.5" />
            {label}
            {childCount !== undefined && ` · dùng cho ${childCount} câu`}
          </span>
        ) : (
          <>
            <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-bold text-white">
              {label}
            </span>
            <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
              {question.questionType}
            </span>
            {question.scoreWeight > 0 && (
              <span className="rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-700">
                {question.scoreWeight} điểm
              </span>
            )}
            {missingAnswer && (
              <span className="rounded bg-slate-50 px-2 py-0.5 text-xs text-slate-400 italic">
                chưa có đáp án
              </span>
            )}
          </>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto h-7 px-2 text-xs text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 hover:text-blue-600"
          onClick={startEdit}
        >
          <Pencil className="mr-1 h-3 w-3" />
          Sửa
        </Button>
      </div>

      <div className="text-sm whitespace-pre-line text-slate-800">
        <MixedContent content={question.content} />
      </div>
      {question.imageUrl && (
        <img
          src={question.imageUrl}
          alt="Hình câu hỏi"
          className="mt-2 max-h-48 rounded border border-slate-100"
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
        <div className="mt-2 rounded bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <span className="font-semibold">Giải thích:</span>{' '}
          <MixedContent content={question.explanation} />
        </div>
      )}
    </div>
  );
}
