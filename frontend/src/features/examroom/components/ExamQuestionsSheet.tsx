import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, BookOpenText, CheckCircle2, Lock, X } from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/Button';
import { ConfirmPopover } from '@/components/shared/confirmPopover';
import { QuestionAnswerView } from '@/components/shared/QuestionAnswerView';
import { LevelPips } from '@/features/questionbank/components/LevelPips';
import { getSubjectPaths } from '@/constants/subjectPaths';
import type { Exam, ExamQuestion } from '@/Models/exams.model';
import {
  useExamQuestions,
  useRemoveQuestionFromExam,
} from '@/hooks/Exam/useExamQuestions';
import { cn } from '@/lib/utils';
import { apiErrorMessage } from '@/utils/apiErrorMessage';
import {
  PART_NAMES,
  examParts,
  normalizeQuestionType,
  type ExamPart,
} from '@/utils/examStructure';
import { QUESTION_TYPE_LIST } from '@/utils/questionAnswer';
import { ContentRenderer } from './ContentRenderer';
import { PartMeter, StructureMeter } from './StructureMeter';

interface ExamQuestionsSheetProps {
  exam: Exam | null;
  onOpenChange: (open: boolean) => void;
}

/** Một câu đứng riêng, hoặc một đoạn văn chung kèm các câu con của nó. */
type Group = { head: ExamQuestion; children: ExamQuestion[] };

type Section = {
  key: string;
  /** null khi môn không có trong cấu trúc đề tốt nghiệp: không có giới hạn câu. */
  part: ExamPart | null;
  numeral: string;
  title: string;
  groups: Group[];
  /** Số câu thật (không tính đoạn văn chung). */
  count: number;
};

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

const NUMERALS = ['I', 'II', 'III', 'IV'];

/**
 * Chia đề thành các phần như đề thật: Phần I trắc nghiệm, Phần II đúng sai,
 * Phần III trả lời ngắn. Đoạn văn chung thuộc phần của câu con đầu tiên.
 * Dạng câu không có trong cấu trúc môn vẫn được hiện (giới hạn 0 -> báo thừa).
 */
function buildSections(subject: string, groups: Group[]): Section[] {
  const parts = examParts(subject);
  const known = parts.length > 0;
  const byType = new Map<string, Group[]>();
  for (const group of groups) {
    const first = group.children[0] ?? group.head;
    const type = normalizeQuestionType(first.questionType) ?? 'other';
    byType.set(type, [...(byType.get(type) ?? []), group]);
  }

  const sections: Section[] = [];
  const keys = [...QUESTION_TYPE_LIST, 'other'] as const;
  for (const key of keys) {
    const sectionGroups = byType.get(key) ?? [];
    const structurePart = parts.find((p) => p.type === key);
    if (!structurePart && sectionGroups.length === 0) continue;

    const numeral = NUMERALS[sections.length];
    const name =
      key === 'other'
        ? 'Dạng câu khác'
        : (PART_NAMES[key as keyof typeof PART_NAMES] ?? key);
    const part: ExamPart | null =
      key === 'other' || !known
        ? null
        : (structurePart ?? {
            type: key as ExamPart['type'],
            numeral,
            name,
            limit: 0,
          });

    sections.push({
      key,
      part: part && { ...part, numeral },
      numeral,
      title: `Phần ${numeral}. ${name}`,
      groups: sectionGroups,
      count: sectionGroups.reduce(
        (sum, g) => sum + (g.head.isPassage ? g.children.length : 1),
        0
      ),
    });
  }
  return sections;
}

const formatScore = (score: number) =>
  `${score.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} điểm`;

export function ExamQuestionsSheet({
  exam,
  onOpenChange,
}: ExamQuestionsSheetProps) {
  const examId = exam?.id ?? null;
  const { data, isPending, error } = useExamQuestions(examId);
  const {
    mutate: removeQuestion,
    isPending: isRemoving,
    error: removeError,
    reset: resetRemove,
  } = useRemoveQuestionFromExam(examId);
  const [notice, setNotice] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  // Mở đề khác -> bỏ thông báo của đề trước, cuộn về đầu.
  useEffect(() => {
    setNotice(null);
    resetRemove();
    bodyRef.current?.scrollTo({ top: 0 });
  }, [examId, resetRemove]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const subject = data?.subject ?? exam?.subject ?? '';
  const questions = useMemo(() => data?.questions ?? [], [data]);
  const sections = useMemo(
    () => buildSections(subject, buildGroups(questions)),
    [subject, questions]
  );
  const questionCount = questions.filter((q) => !q.isPassage).length;
  const roomCodes = data?.roomCodes ?? [];
  const locked = roomCodes.length > 0;
  const { icon: SubjectIcon, name: subjectName } = getSubjectPaths(subject);

  const remove = (question: ExamQuestion) => {
    setNotice(null);
    removeQuestion(question.id, {
      onSuccess: (res) =>
        setNotice(res.data.message || 'Đã gỡ câu hỏi khỏi đề thi'),
    });
  };

  const removeButton = (
    question: ExamQuestion,
    label: string,
    description: string
  ) =>
    !locked && (
      <ConfirmPopover
        title={
          question.isPassage ? 'Gỡ đoạn văn khỏi đề?' : `Gỡ ${label} khỏi đề?`
        }
        description={description}
        onConfirm={() => remove(question)}
        confirmText="Gỡ khỏi đề"
        confirmVariant="destructive"
        cancelText="Hủy"
        side="left"
      >
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isRemoving}
          aria-label={
            question.isPassage
              ? `Gỡ đoạn văn (${label}) khỏi đề`
              : `Gỡ ${label} khỏi đề`
          }
          className="text-graphite/55 hover:text-pen hover:bg-pen/5 h-7 shrink-0 gap-1 px-2 text-xs"
        >
          <X className="size-3.5" />
          Gỡ
        </Button>
      </ConfirmPopover>
    );

  const renderQuestion = (
    q: ExamQuestion,
    label: string,
    siblings: ExamQuestion[] = []
  ) => {
    const isLastChild = !!q.parentId && siblings.length === 1;
    const description = isLastChild
      ? 'Đây là câu cuối của đoạn văn chung nên đoạn văn cũng được gỡ theo. Câu hỏi vẫn còn trong ngân hàng.'
      : 'Câu hỏi chỉ bị gỡ khỏi đề này, vẫn còn trong ngân hàng câu hỏi.';
    return (
      <li key={q.id} className="flex gap-4 py-4">
        <span className="font-display text-graphite w-14 shrink-0 pt-0.5 text-sm font-semibold">
          {label}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-graphite text-sm leading-relaxed [&_.katex-display]:my-1 [&_.katex-display]:text-left">
            <ContentRenderer content={q.content} block imageUrl={q.imageUrl} />
          </div>
          <QuestionAnswerView
            questionType={q.questionType}
            options={q.options}
            correctAnswer={q.correctAnswer}
            compact
          />
          <div className="text-graphite/60 mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <LevelPips level={q.level} />
            {q.topic && <span>{q.topic}</span>}
            {q.scoreWeight > 0 && (
              <span className="tabular-nums">{formatScore(q.scoreWeight)}</span>
            )}
          </div>
        </div>
        {removeButton(q, label, description)}
      </li>
    );
  };

  const renderSection = (section: Section) => {
    let n = 0;
    const next = () => `Câu ${++n}`;
    const headingId = `exam-part-${section.key}`;
    return (
      <section
        key={section.key}
        aria-labelledby={headingId}
        className="scroll-mt-4"
        id={`${headingId}-section`}
      >
        <div className="bg-sheet border-ink/10 rounded-xl border px-4 py-3">
          {section.part ? (
            <PartMeter
              part={section.part}
              count={section.count}
              headingId={headingId}
            />
          ) : (
            <div className="flex items-baseline justify-between gap-3">
              <h3
                id={headingId}
                className="font-display text-graphite text-sm font-semibold"
              >
                {section.title}
              </h3>
              <p className="text-graphite/60 text-sm tabular-nums">
                {section.count} câu
              </p>
            </div>
          )}
        </div>

        <ol className="divide-ink/8 divide-y px-1">
          {section.groups.map(({ head, children }) => {
            if (!head.isPassage) return renderQuestion(head, next());
            const first = n + 1;
            const labels = children.map(() => next());
            const range =
              labels.length > 1
                ? `Câu ${first}–${n}`
                : (labels[0] ?? 'chưa có câu');
            return (
              <li key={head.id} className="py-4">
                <div className="border-ink/25 border-l-2 pl-4">
                  <div className="mb-2 flex items-center gap-2">
                    <BookOpenText className="text-ink size-4 shrink-0" />
                    <p className="text-ink text-xs font-semibold">
                      Đoạn văn chung · dùng cho {range}
                    </p>
                    <span className="ml-auto">
                      {removeButton(
                        head,
                        range,
                        `Gỡ đoạn văn sẽ gỡ luôn ${children.length} câu đi kèm khỏi đề. Các câu vẫn còn trong ngân hàng.`
                      )}
                    </span>
                  </div>
                  <div className="text-graphite text-sm leading-relaxed [&_.katex-display]:my-1 [&_.katex-display]:text-left">
                    <ContentRenderer
                      content={head.content}
                      block
                      imageUrl={head.imageUrl}
                    />
                  </div>
                  <ol className="divide-ink/8 mt-2 divide-y">
                    {children.map((child, i) =>
                      renderQuestion(child, labels[i], children)
                    )}
                  </ol>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    );
  };

  const jumpTo = (key: string) =>
    document
      .getElementById(`exam-part-${key}-section`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const removeMessage = removeError
    ? (apiErrorMessage(removeError) ??
      'Không gỡ được câu hỏi. Kiểm tra kết nối mạng rồi thử lại.')
    : null;

  return (
    <Sheet open={!!exam} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 bg-white p-0 sm:max-w-3xl"
      >
        <SheetHeader className="border-ink/10 bg-sheet gap-0 border-b px-5 pt-5 pb-4 text-left md:px-6">
          <p className="text-graphite/70 flex items-center gap-1.5 pr-10 text-xs font-medium">
            <SubjectIcon className="text-ink size-4" aria-hidden="true" />
            {subjectName === 'Môn học khác' ? subject : subjectName}
            {exam?.duration ? <> · {exam.duration} phút</> : null}
          </p>
          <SheetTitle className="font-display text-graphite mt-1 pr-10 text-xl leading-snug font-bold">
            {exam?.title}
          </SheetTitle>
          <SheetDescription className="sr-only">
            Danh sách câu hỏi trong đề, chia theo từng phần.
          </SheetDescription>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <StructureMeter
              subject={subject}
              count={questionCount}
              className="w-56"
            />
            {sections.length > 1 && (
              <nav
                aria-label="Các phần của đề"
                className="flex flex-wrap gap-1.5"
              >
                {sections.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => jumpTo(s.key)}
                    className="border-ink/15 text-graphite hover:border-ink/40 focus-visible:ring-ink/40 rounded-full border bg-white/60 px-3 py-1 text-xs font-medium tabular-nums outline-none hover:bg-white focus-visible:ring-2"
                  >
                    Phần {s.numeral}
                    <span className="text-graphite/55 ml-1">
                      {s.count}
                      {s.part?.limit ? `/${s.part.limit}` : null}
                    </span>
                  </button>
                ))}
              </nav>
            )}
          </div>

          {data && (
            <p
              className={cn(
                'mt-4 flex items-start gap-2 text-xs leading-relaxed',
                locked ? 'text-graphite' : 'text-graphite/65'
              )}
            >
              {locked && <Lock className="text-ink mt-px size-3.5 shrink-0" />}
              {locked ? (
                <span>
                  Đang dùng ở phòng thi{' '}
                  <strong className="font-semibold">
                    {roomCodes.join(', ')}
                  </strong>
                  , nên câu hỏi đã bị khoá. Muốn đổi câu hỏi thì tạo đề mới.
                </span>
              ) : (
                'Chưa dùng trong phòng thi nào. Gỡ câu chỉ bỏ câu khỏi đề này, câu vẫn còn trong ngân hàng.'
              )}
            </p>
          )}
        </SheetHeader>

        <div ref={bodyRef} className="flex-1 overflow-y-auto px-5 py-5 md:px-6">
          <div aria-live="polite" className="empty:hidden">
            {notice && (
              <p className="border-ink/20 bg-ink/5 text-graphite mb-4 flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm">
                <CheckCircle2 className="text-ink size-4 shrink-0" />
                {notice}
              </p>
            )}
          </div>
          {removeMessage && (
            <div
              role="alert"
              className="border-pen/25 bg-pen/5 text-graphite mb-4 flex items-start gap-3 rounded-xl border px-4 py-3 text-sm"
            >
              <AlertCircle className="text-pen mt-0.5 size-4 shrink-0" />
              <p className="flex-1">{removeMessage}</p>
              <button
                type="button"
                onClick={resetRemove}
                className="text-graphite/70 hover:text-graphite focus-visible:ring-ink/40 shrink-0 rounded font-medium outline-none hover:underline focus-visible:ring-2"
              >
                Đóng
              </button>
            </div>
          )}

          {isPending ? (
            <div
              aria-busy="true"
              aria-label="Đang tải câu hỏi"
              className="space-y-5"
            >
              <div className="bg-ink/8 h-12 animate-pulse rounded-xl" />
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex animate-pulse gap-4">
                  <div className="bg-ink/8 h-4 w-12 rounded" />
                  <div className="flex-1 space-y-2">
                    <div className="bg-ink/8 h-4 w-full rounded" />
                    <div className="bg-ink/8 h-4 w-2/3 rounded" />
                    <div className="bg-ink/5 mt-3 h-8 w-1/2 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="py-16 text-center">
              <p className="font-display text-graphite font-semibold">
                Không tải được câu hỏi của đề
              </p>
              <p className="text-graphite/65 mt-1 text-sm">
                {apiErrorMessage(error) ??
                  'Kiểm tra kết nối mạng rồi mở lại đề.'}
              </p>
            </div>
          ) : questions.length === 0 ? (
            <div className="py-16 text-center">
              <p className="font-display text-graphite font-semibold">
                Đề chưa có câu hỏi nào
              </p>
              <p className="text-graphite/65 mt-1 text-sm">
                Các câu đã gỡ hết khỏi đề. Câu hỏi vẫn còn trong ngân hàng.
              </p>
            </div>
          ) : (
            <div className="space-y-8">{sections.map(renderSection)}</div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
