import { memo } from 'react';
import { cn } from '@/lib/utils';
import { answerProgress, type ExamSection } from '../examLayout';

interface AnswerSheetProps {
  sections: ExamSection[];
  answers: Record<string, string>;
  onJump: (questionId: string) => void;
}

/** Phiếu trả lời: mỗi ô một câu, tô đậm câu đã làm. Bấm để tới câu đó. */
export const AnswerSheet = memo(function AnswerSheet({
  sections,
  answers,
  onJump,
}: AnswerSheetProps) {
  return (
    <div className="space-y-4">
      {sections.map((section) => (
        <div key={section.title}>
          <p className="text-graphite/60 mb-2 text-xs font-semibold">
            {section.title}
          </p>
          <ol className="grid grid-cols-6 gap-1.5 sm:grid-cols-8 lg:grid-cols-5 xl:grid-cols-6">
            {section.questions.map((q) => {
              const progress = answerProgress(q, answers[q.id]);
              const state =
                progress === 'done'
                  ? 'đã trả lời'
                  : progress === 'partial'
                    ? 'trả lời chưa đủ ý'
                    : 'chưa trả lời';
              return (
                <li key={q.id}>
                  <button
                    type="button"
                    onClick={() => onJump(q.id)}
                    aria-label={`Câu ${q.number}, ${state}`}
                    className={cn(
                      'focus-visible:ring-ink/40 flex h-9 w-full items-center justify-center rounded-lg border text-sm font-semibold tabular-nums transition-colors outline-none focus-visible:ring-2',
                      progress === 'done' && 'border-ink bg-ink text-white',
                      progress === 'partial' &&
                        'border-ink text-ink bg-ink/10 border-dashed',
                      progress === 'empty' &&
                        'border-ink/15 text-graphite/70 hover:border-ink/40 bg-white'
                    )}
                  >
                    {q.number}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
      <ul className="text-graphite/60 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <li className="flex items-center gap-1.5">
          <span className="bg-ink size-3 rounded" aria-hidden="true" /> Đã làm
        </li>
        <li className="flex items-center gap-1.5">
          <span
            className="border-ink bg-ink/10 size-3 rounded border border-dashed"
            aria-hidden="true"
          />{' '}
          Chưa đủ ý
        </li>
        <li className="flex items-center gap-1.5">
          <span
            className="border-ink/20 size-3 rounded border bg-white"
            aria-hidden="true"
          />{' '}
          Chưa làm
        </li>
      </ul>
    </div>
  );
});
