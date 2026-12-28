import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  CloudOff,
  ListChecks,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import Logo from '@/components/ui/Logo';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { AnswerSheet } from '@/features/studentexam/components/AnswerSheet';
import { ExamCountdown } from '@/features/studentexam/components/ExamCountdown';
import { ExamQuestionCard } from '@/features/studentexam/components/ExamQuestionCard';
import { SubmitExamDialog } from '@/features/studentexam/components/SubmitExamDialog';
import {
  buildSections,
  countAnswered,
} from '@/features/studentexam/examLayout';
import {
  clearAnswerBackup,
  useExamAnswers,
  type SaveState,
} from '@/hooks/StudentExam/useExamAnswers';
import {
  apiErrorCode,
  useSubmission,
} from '@/hooks/StudentExam/useStudentRoom';
import type { Submission } from '@/Models/studentExam.model';
import { cn } from '@/lib/utils';
import { formatDateTime } from '@/utils/dateTime';

export const TakeExam = () => {
  const { submissionId } = useParams<{ submissionId: string }>();
  const { data, isPending, error, refetch, dataUpdatedAt } =
    useSubmission(submissionId);

  if (!data) {
    return (
      <ExamShell>
        {isPending ? (
          <div className="text-graphite/60 flex items-center justify-center gap-2 py-24">
            <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            Đang mở đề…
          </div>
        ) : (
          <ExamLoadError error={error} onRetry={() => refetch()} />
        )}
      </ExamShell>
    );
  }

  if (data.status !== 'doing') {
    return (
      <ExamShell>
        <SubmittedView submission={data} />
      </ExamShell>
    );
  }

  return (
    <ExamRunner
      key={data.id}
      submission={data}
      clockOffsetMs={Date.parse(data.serverTime) - dataUpdatedAt}
      onFinished={() => void refetch()}
    />
  );
};

function ExamShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="font-display text-graphite bg-sheet/50 min-h-screen antialiased">
      <header className="border-ink/10 border-b bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center px-4">
          <Link
            to="/dashboard"
            className="text-ink"
            aria-label="Về trang tổng quan"
          >
            <Logo as="span" />
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}

interface ExamRunnerProps {
  submission: Submission;
  clockOffsetMs: number;
  onFinished: () => void;
}

function ExamRunner({
  submission,
  clockOffsetMs,
  onFinished,
}: ExamRunnerProps) {
  const sections = useMemo(
    () => buildSections(submission.questions),
    [submission.questions]
  );
  const {
    answers,
    setAnswer,
    saveState,
    saveError,
    submit,
    isSubmitting,
    submitError,
  } = useExamAnswers(submission, { onFinished });
  const { done, partial } = countAnswered(submission.questions, answers);
  const total = submission.questionCount;

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [timeUp, setTimeUp] = useState(false);

  // Câu cần tới sau khi đóng phiếu trả lời (mobile): đợi sheet đóng xong
  // mới cuộn và đặt focus, nếu không Radix trả focus về nút mở sheet.
  const pendingJump = useRef<string | null>(null);
  const jump = useCallback(
    (questionId: string) => {
      if (sheetOpen) {
        pendingJump.current = questionId;
        setSheetOpen(false);
        return;
      }
      focusQuestion(questionId);
    },
    [sheetOpen]
  );

  // Hết giờ: tự nộp. Lỗi mạng thì server cũng tự nộp bài khi quá hạn,
  // nên chỉ cần cho học sinh thử lại để thấy kết quả.
  const submitOnTimeUp = useCallback(() => {
    setConfirmOpen(false);
    setTimeUp(true);
    submit().catch(() => undefined);
  }, [submit]);

  const confirmSubmit = () => {
    submit().catch(() => undefined);
  };

  return (
    <div className="font-display text-graphite bg-sheet/50 min-h-screen pb-24 antialiased lg:pb-10">
      <header className="border-ink/10 sticky top-0 z-30 border-b bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <h1 className="text-graphite truncate text-[15px] font-semibold sm:text-base">
              {submission.examTitle}
            </h1>
            <p className="text-graphite/60 truncate text-xs">
              {submission.roomName} · Mã đề{' '}
              <span className="text-ink font-semibold tabular-nums">
                {submission.paperCode}
              </span>
            </p>
          </div>
          <SaveIndicator state={saveState} error={saveError} />
          <ExamCountdown
            deadline={submission.deadline}
            clockOffsetMs={clockOffsetMs}
            onExpire={submitOnTimeUp}
          />
          <Button
            variant="dark"
            className="hidden lg:inline-flex"
            onClick={() => setConfirmOpen(true)}
          >
            Nộp bài
          </Button>
        </div>
        {saveState === 'error' && saveError && (
          <p
            role="status"
            className="bg-pen/5 text-graphite border-pen/20 border-t px-4 py-1.5 text-center text-xs sm:hidden"
          >
            {saveError}
          </p>
        )}
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <main className="min-w-0 space-y-8">
          {sections.map((section) => (
            <section key={section.title} aria-labelledby={`s-${section.title}`}>
              <div className="mb-3">
                <h2
                  id={`s-${section.title}`}
                  className="text-ink text-base font-bold"
                >
                  {section.title}
                </h2>
                {section.hint && (
                  <p className="text-graphite/60 text-sm">{section.hint}</p>
                )}
              </div>
              <div className="space-y-3">
                {section.items.map((question) => (
                  <ExamQuestionCard
                    key={question.id}
                    question={question}
                    allQuestions={submission.questions}
                    answer={answers[question.id]}
                    disabled={timeUp || isSubmitting}
                    onAnswer={setAnswer}
                  />
                ))}
              </div>
            </section>
          ))}
          <div className="border-ink/10 flex flex-col items-center gap-3 rounded-2xl border border-dashed bg-white px-5 py-6 text-center">
            <p className="text-graphite/70 text-sm">
              Đã làm {done}/{total} câu. Kiểm tra lại rồi nộp bài.
            </p>
            <Button
              variant="dark"
              size="lg"
              onClick={() => setConfirmOpen(true)}
            >
              Nộp bài
            </Button>
          </div>
        </main>

        <aside className="hidden lg:block">
          <div className="border-ink/10 sticky top-24 space-y-4 rounded-2xl border bg-white p-4">
            <div className="flex items-baseline justify-between">
              <h2 className="text-graphite text-sm font-semibold">
                Phiếu trả lời
              </h2>
              <span className="text-graphite/60 text-xs tabular-nums">
                Đã làm {done}/{total}
              </span>
            </div>
            <AnswerSheet sections={sections} answers={answers} onJump={jump} />
          </div>
        </aside>
      </div>

      {/* Mobile: thanh dưới cùng */}
      <div className="border-ink/10 fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t bg-white/95 px-4 py-2.5 backdrop-blur-md lg:hidden">
        <Button
          variant="outline"
          className="flex-1"
          onClick={() => setSheetOpen(true)}
        >
          <ListChecks className="size-4" aria-hidden="true" />
          Đã làm {done}/{total}
        </Button>
        <Button
          variant="dark"
          className="flex-1"
          onClick={() => setConfirmOpen(true)}
        >
          Nộp bài
        </Button>
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          onCloseAutoFocus={(event) => {
            const target = pendingJump.current;
            if (!target) return;
            pendingJump.current = null;
            event.preventDefault();
            focusQuestion(target);
          }}
          side="bottom"
          className="font-display max-h-[80vh] overflow-y-auto"
        >
          <SheetHeader>
            <SheetTitle>Phiếu trả lời</SheetTitle>
            <SheetDescription>
              Đã làm {done}/{total} câu. Chọn một câu để tới câu đó.
            </SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            <AnswerSheet sections={sections} answers={answers} onJump={jump} />
          </div>
        </SheetContent>
      </Sheet>

      <SubmitExamDialog
        open={confirmOpen && !timeUp}
        onOpenChange={setConfirmOpen}
        total={total}
        done={done}
        partial={partial}
        isSubmitting={isSubmitting}
        error={submitError}
        onConfirm={confirmSubmit}
      />

      {timeUp && (
        <TimeUpOverlay
          isSubmitting={isSubmitting}
          error={submitError}
          onRetry={() => submit().catch(() => onFinished())}
        />
      )}
    </div>
  );
}

function focusQuestion(questionId: string) {
  const target = document.getElementById(`q-${questionId}`);
  if (!target) return;
  target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  target
    .querySelector<HTMLElement>('input:not([disabled])')
    ?.focus({ preventScroll: true });
}

function SaveIndicator({
  state,
  error,
}: {
  state: SaveState;
  error: string | null;
}) {
  if (state === 'error') {
    return (
      <span
        className="text-pen hidden items-center gap-1.5 text-xs font-medium sm:inline-flex"
        title={error ?? undefined}
        role="status"
      >
        <CloudOff className="size-4" aria-hidden="true" />
        Chưa lưu được, đang thử lại
      </span>
    );
  }
  const saving = state === 'saving' || state === 'pending';
  return (
    <span
      className={cn(
        'text-graphite/55 hidden items-center gap-1.5 text-xs sm:inline-flex',
        saving && 'text-graphite/70'
      )}
    >
      {saving ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
      )}
      {saving ? 'Đang lưu…' : 'Đã lưu'}
    </span>
  );
}

function TimeUpOverlay({
  isSubmitting,
  error,
  onRetry,
}: {
  isSubmitting: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="time-up-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-white/85 px-4 backdrop-blur-sm"
    >
      <div className="border-ink/10 w-full max-w-sm rounded-3xl border bg-white p-6 text-center shadow-lg">
        <h2 id="time-up-title" className="text-graphite text-lg font-semibold">
          Hết giờ làm bài
        </h2>
        {error ? (
          <>
            <p className="text-graphite/75 mt-2 text-sm leading-relaxed">
              {error} Các câu đã lưu vẫn được tính, bài sẽ được nộp tự động.
            </p>
            <Button variant="dark" className="mt-5" onClick={onRetry}>
              Thử lại
            </Button>
          </>
        ) : (
          <p className="text-graphite/70 mt-2 flex items-center justify-center gap-2 text-sm">
            {isSubmitting && (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            )}
            Đang nộp bài…
          </p>
        )}
      </div>
    </div>
  );
}

function SubmittedView({ submission }: { submission: Submission }) {
  useEffect(() => {
    clearAnswerBackup(submission.id);
  }, [submission.id]);

  return (
    <section className="border-ink/10 mx-auto max-w-md rounded-3xl border bg-white px-6 py-8 text-center">
      <span className="bg-ink/10 text-ink mx-auto flex size-12 items-center justify-center rounded-full">
        <CheckCircle2 className="size-6" aria-hidden="true" />
      </span>
      <h1 className="text-graphite mt-4 text-xl font-semibold">Đã nộp bài</h1>
      <p className="text-graphite/70 mt-1 text-sm">{submission.examTitle}</p>

      <dl className="border-ink/10 divide-ink/10 mt-6 divide-y rounded-2xl border text-left text-sm">
        <Row label="Phòng thi" value={submission.roomName} />
        <Row label="Mã đề" value={submission.paperCode} />
        <Row
          label="Đã làm"
          value={`${submission.answeredCount}/${submission.questionCount} câu`}
        />
        {submission.submittedAt && (
          <Row label="Nộp lúc" value={formatDateTime(submission.submittedAt)} />
        )}
      </dl>

      <Button asChild variant="dark" className="mt-6">
        <Link to="/dashboard">Về trang tổng quan</Link>
      </Button>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-2.5">
      <dt className="text-graphite/60">{label}</dt>
      <dd className="text-graphite font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function ExamLoadError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  const notFound = ['SUBMISSION_NOT_FOUND', 'VALIDATION_ERROR'].includes(
    apiErrorCode(error) ?? ''
  );
  return (
    <section className="border-ink/10 mx-auto max-w-md rounded-3xl border bg-white px-6 py-8 text-center">
      <AlertCircle className="text-pen mx-auto size-8" aria-hidden="true" />
      <h1 className="text-graphite mt-3 text-lg font-semibold">
        {notFound ? 'Không tìm thấy bài làm' : 'Chưa mở được đề'}
      </h1>
      <p className="text-graphite/70 mt-1 text-sm">
        {notFound
          ? 'Đường dẫn không đúng hoặc bài làm này không phải của bạn.'
          : 'Kiểm tra kết nối mạng rồi thử lại.'}
      </p>
      <div className="mt-5 flex justify-center gap-2">
        {!notFound && (
          <Button variant="dark" onClick={onRetry}>
            Thử lại
          </Button>
        )}
        <Button asChild variant="outline">
          <Link to="/dashboard/join">Vào phòng thi</Link>
        </Button>
      </div>
    </section>
  );
}
