import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { MixedContent } from '@/components/ui/MixedContent';
import type { ExtractedQuestion } from '@/api/exam/extractExamPdf.api';
import { Pencil, Save, X } from 'lucide-react';

interface EditableQuestionCardProps {
  question: ExtractedQuestion;
  index: number;
  onSave: (updated: ExtractedQuestion) => void;
}

const QUESTION_TYPES = ['Trắc nghiệm', 'Đúng/Sai', 'Trả lời ngắn'];

export function EditableQuestionCard({
  question,
  index,
  onSave,
}: EditableQuestionCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<ExtractedQuestion>(question);

  const handleEdit = () => {
    setDraft({ ...question });
    setIsEditing(true);
  };

  const handleCancel = () => {
    setIsEditing(false);
  };

  const handleSave = () => {
    onSave(draft);
    setIsEditing(false);
  };

  const updateOption = (key: string, content: string) => {
    const current = draft.options ?? {};
    setDraft({
      ...draft,
      options: {
        ...current,
        [key]: { ...current[key], content },
      },
    });
  };

  if (isEditing) {
    return (
      <div className="rounded-lg border-2 border-blue-300 bg-blue-50/30 p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
              {index + 1}
            </span>
            <span className="text-xs font-semibold text-blue-700">
              Đang chỉnh sửa
            </span>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-slate-500 hover:text-slate-700"
              onClick={handleCancel}
            >
              <X className="mr-1 h-3 w-3" />
              Hủy
            </Button>
            <Button
              size="sm"
              className="h-7 rounded-md bg-blue-600 px-3 text-xs text-white hover:bg-blue-700"
              onClick={handleSave}
            >
              <Save className="mr-1 h-3 w-3" />
              Lưu
            </Button>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Nội dung câu hỏi
            </label>
            <textarea
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none"
              rows={3}
              value={draft.content}
              onChange={(e) => setDraft({ ...draft, content: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Loại câu hỏi
              </label>
              <select
                className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none"
                value={draft.questionType}
                onChange={(e) =>
                  setDraft({ ...draft, questionType: e.target.value })
                }
              >
                {QUESTION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Điểm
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

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Đáp án đúng
            </label>
            <Input
              className="h-8 text-sm"
              placeholder="VD: A, hoặc để trống"
              value={draft.correctAnswer}
              onChange={(e) =>
                setDraft({ ...draft, correctAnswer: e.target.value })
              }
            />
          </div>

          {draft.options && (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600">
                Đáp án
              </label>
              {Object.entries(draft.options).map(([key, opt]) => (
                <div key={key} className="flex items-center gap-2">
                  <span className="w-5 text-center text-xs font-bold text-slate-500">
                    {key}
                  </span>
                  <Input
                    className="h-8 flex-1 text-sm"
                    value={opt.content}
                    onChange={(e) => updateOption(key, e.target.value)}
                  />
                </div>
              ))}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Giải thích (tùy chọn)
            </label>
            <textarea
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 focus:outline-none"
              rows={2}
              placeholder="Lời giải hoặc giải thích..."
              value={draft.explanation ?? ''}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  explanation: e.target.value || null,
                })
              }
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="group rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 flex items-center gap-2">
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-white">
          {index + 1}
        </span>
        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
          {question.questionType}
        </span>
        {question.scoreWeight > 0 && (
          <span className="rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-700">
            {question.scoreWeight} điểm
          </span>
        )}
        {question.correctAnswer && (
          <span className="rounded bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">
            Đáp án: {question.correctAnswer}
          </span>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto h-7 px-2 text-xs text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 hover:text-blue-600"
          onClick={handleEdit}
        >
          <Pencil className="mr-1 h-3 w-3" />
          Sửa
        </Button>
      </div>
      <div className="text-sm text-slate-800">
        <MixedContent content={question.content} />
      </div>
      {question.imageUrl && (
        <img
          src={question.imageUrl}
          alt="Hình câu hỏi"
          className="mt-2 max-h-40 rounded border border-slate-100"
        />
      )}
      {question.options && (
        <div className="mt-2 space-y-1 pl-4">
          {Object.entries(question.options).map(([key, opt]) => (
            <p key={key} className="text-xs text-slate-600">
              <span className="font-semibold">{key}.</span>{' '}
              <MixedContent content={opt.content} />
              {opt.imageUrl && (
                <img
                  src={opt.imageUrl}
                  alt={`Hình ${key}`}
                  className="mt-1 inline-block h-16 rounded border border-slate-100"
                />
              )}
            </p>
          ))}
        </div>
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
