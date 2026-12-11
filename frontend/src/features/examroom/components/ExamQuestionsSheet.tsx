import { useMemo } from 'react';
import { BookOpenText, Loader2, Lock, MinusCircle } from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/Button';
import { ConfirmPopover } from '@/components/shared/confirmPopover';
import { QuestionAnswerView } from '@/components/shared/QuestionAnswerView';
import { ContentRenderer } from './ContentRenderer';
import type { Exam, ExamQuestion } from '@/Models/exams.model';
import {
  useExamQuestions,
  useRemoveQuestionFromExam,
} from '@/hooks/Exam/useExamQuestions';
import { QUESTION_TYPE_LIST } from '@/utils/questionAnswer';

interface ExamQuestionsSheetProps {
  exam: Exam | null;
  onOpenChange: (open: boolean) => void;
}

type Group = { head: ExamQuestion; children: ExamQuestion[] };

/** Gom đoạn văn chung với các câu con của nó, giữ thứ tự trong đề. */
function buildGroups(questions: ExamQuestion[]): Group[] {
  const ids = new Set(questions.map((q) => q.id));
  const groups: Group[] = [];
  for (const q of questions) {
    if (q.isPassage) {
      groups.push({
        head: q,
        children: questions.filter((c) => c.parentId === q.id),
      });
    } else if (!q.parentId || !ids.has(q.parentId)) {
      groups.push({ head: q, children: [] });
    }
  }
  return groups;
}

export function ExamQuestionsSheet({
  exam,
  onOpenChange,
}: ExamQuestionsSheetProps) {
  const examId = exam?.id ?? null;
  const { data, isPending } = useExamQuestions(examId);
  const { mutate: removeQuestion, isPending: isRemoving } =
    useRemoveQuestionFromExam(examId);

  const questions = useMemo(() => data?.questions ?? [], [data]);
  const groups = useMemo(() => buildGroups(questions), [questions]);
  const locked = (data?.roomCodes.length ?? 0) > 0;

  // Số thứ tự câu theo từng loại (Phần I/II/III đánh số riêng như đề thật).
  const labels = useMemo(() => {
    const counters: Record<string, number> = {};
    const result: Record<string, string> = {};
    for (const q of questions) {
      if (q.isPassage) continue;
      counters[q.questionType] = (counters[q.questionType] ?? 0) + 1;
      result[q.id] = `Câu ${counters[q.questionType]}`;
    }
    return result;
  }, [questions]);

  const countByType = QUESTION_TYPE_LIST.map((type) => ({
    type,
    count: questions.filter((q) => !q.isPassage && q.questionType === type)
      .length,
  })).filter((x) => x.count > 0);

  const removeButton = (question: ExamQuestion, description: string) =>
    !locked && (
      <ConfirmPopover
        title={
          question.isPassage ? 'Gỡ đoạn văn khỏi đề?' : 'Gỡ câu hỏi khỏi đề?'
        }
        description={description}
        onConfirm={() => removeQuestion(question.id)}
        confirmText="Gỡ khỏi đề"
        confirmVariant="destructive"
        cancelText="Hủy"
        side="left"
      >
        <Button
          variant="ghost"
          size="sm"
          disabled={isRemoving}
          className="ml-auto h-7 shrink-0 px-2 text-xs text-slate-400 hover:bg-rose-50 hover:text-rose-600"
        >
          <MinusCircle className="mr-1 h-3.5 w-3.5" />
          Gỡ khỏi đề
        </Button>
      </ConfirmPopover>
    );

  const renderQuestion = (q: ExamQuestion, siblings: ExamQuestion[] = []) => {
    const isLastChild = !!q.parentId && siblings.length === 1;
    const description = isLastChild
      ? 'Đây là câu cuối của đoạn văn chung nên đoạn văn cũng sẽ được gỡ khỏi đề. Câu hỏi vẫn còn trong ngân hàng.'
      : 'Câu hỏi chỉ bị gỡ khỏi đề này, vẫn còn trong ngân hàng câu hỏi.';
    return (
      <div
        key={q.id}
        className={`rounded-lg border border-slate-200 bg-white p-3 ${q.parentId ? 'ml-5 border-l-4 border-l-amber-300' : ''}`}
      >
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-bold text-white">
            {labels[q.id]}
          </span>
          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
            {q.questionType}
          </span>
          {q.scoreWeight > 0 && (
            <span className="rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-700">
              {q.scoreWeight} điểm
            </span>
          )}
          {removeButton(q, description)}
        </div>
        <ContentRenderer
          content={q.content}
          block
          imageUrl={q.imageUrl}
          className="text-sm"
        />
        <QuestionAnswerView
          questionType={q.questionType}
          options={q.options}
          correctAnswer={q.correctAnswer}
          compact
        />
      </div>
    );
  };

  return (
    <Sheet open={!!exam} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto p-4 sm:max-w-2xl"
      >
        <SheetHeader className="border-b pb-4 text-left">
          <SheetTitle className="text-lg font-bold text-slate-800">
            {exam?.title}
          </SheetTitle>
          <SheetDescription className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant="outline">{exam?.subject}</Badge>
            {countByType.map(({ type, count }) => (
              <span key={type}>
                {type}: <strong>{count}</strong>
              </span>
            ))}
          </SheetDescription>
        </SheetHeader>

        {locked && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Đề đang được dùng trong phòng thi {data?.roomCodes.join(', ')} nên
            không thể gỡ câu hỏi.
          </div>
        )}

        <div className="mt-4 space-y-3">
          {isPending && (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Đang tải câu hỏi...
            </div>
          )}
          {!isPending && groups.length === 0 && (
            <p className="py-10 text-center text-sm text-slate-400">
              Đề chưa có câu hỏi nào.
            </p>
          )}
          {groups.map(({ head, children }) =>
            head.isPassage ? (
              <div key={head.id} className="space-y-2">
                <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                      <BookOpenText className="h-3.5 w-3.5" />
                      Đoạn văn chung · dùng cho {children.length} câu
                    </span>
                    {removeButton(
                      head,
                      `Gỡ đoạn văn sẽ gỡ luôn ${children.length} câu con của nó khỏi đề. Các câu vẫn còn trong ngân hàng.`
                    )}
                  </div>
                  <ContentRenderer
                    content={head.content}
                    block
                    imageUrl={head.imageUrl}
                    className="text-sm"
                  />
                </div>
                {children.map((child) => renderQuestion(child, children))}
              </div>
            ) : (
              renderQuestion(head)
            )
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
