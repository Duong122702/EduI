import { useId } from 'react';
import { ListPlus, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { QuestionAnswerView } from '@/components/shared/QuestionAnswerView';
import { LevelPips } from '@/features/questionbank/components/LevelPips';
import type { Question } from '@/Models/questions.model';
import type { ExamPart } from '@/utils/examStructure';
import { ContentRenderer } from './ContentRenderer';
import { PartMeter } from './StructureMeter';

interface ExamPartSectionProps {
  part: ExamPart;
  questions: Question[];
  onPick: () => void;
  onRemove: (question: Question) => void;
}

/** Một phần của đề: thanh đếm câu, danh sách câu đã chọn và nút chọn câu. */
export function ExamPartSection({
  part,
  questions,
  onPick,
  onRemove,
}: ExamPartSectionProps) {
  const headingId = useId();
  const isFull = questions.length >= part.limit;

  return (
    <section
      aria-labelledby={headingId}
      className="border-ink/10 rounded-2xl border bg-white"
    >
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 p-4 md:px-5">
        <PartMeter
          part={part}
          count={questions.length}
          headingId={headingId}
          className="min-w-60 flex-1"
        />
        <Button
          type="button"
          variant="outline"
          className="border-ink/20 text-ink hover:bg-ink/5 h-9"
          onClick={onPick}
        >
          <ListPlus />
          {isFull ? 'Đổi câu' : 'Chọn câu'}
        </Button>
      </div>

      {questions.length === 0 ? (
        <p className="border-ink/10 text-graphite/60 border-t px-5 py-6 text-sm">
          Chưa có câu nào. Chọn tối đa {part.limit} câu từ ngân hàng câu hỏi.
        </p>
      ) : (
        <ol className="divide-ink/5 border-ink/10 divide-y border-t">
          {questions.map((question, index) => (
            <li key={question.id} className="flex gap-4 px-4 py-4 md:px-5">
              <span className="font-display text-graphite w-14 shrink-0 pt-0.5 text-sm font-semibold">
                Câu {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-graphite text-sm leading-relaxed [&_.katex-display]:my-1 [&_.katex-display]:text-left">
                  <ContentRenderer
                    content={question.content}
                    block
                    imageUrl={question.imageUrl}
                  />
                </div>
                <QuestionAnswerView
                  questionType={question.questionType}
                  options={question.options}
                  correctAnswer={question.correctAnswer}
                  compact
                />
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <LevelPips level={question.level} />
                  {question.parentId && (
                    <span className="text-graphite/60 text-xs">
                      Đoạn văn chung đi kèm sẽ được thêm vào đề
                    </span>
                  )}
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Bỏ câu ${index + 1} khỏi Phần ${part.numeral}`}
                title="Bỏ khỏi đề"
                className="text-graphite/50 hover:text-pen hover:bg-pen/5 shrink-0"
                onClick={() => onRemove(question)}
              >
                <X />
              </Button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
