import { useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Loader2,
  RotateCw,
  ShieldAlert,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { clearAnswerBackup } from '@/hooks/StudentExam/useExamAnswers';
import type { Submission } from '@/Models/studentExam.model';
import { formatDateTime } from '@/utils/dateTime';
import { formatScore } from '@/utils/score';
import { buildSections } from '../examLayout';
import { ExamQuestionCard } from './ExamQuestionCard';
import { ReviewQuestionCard } from './ReviewQuestionCard';

interface SubmissionResultViewProps {
  submission: Submission;
  onRefresh: () => void;
  refreshing: boolean;
}

const noop = () => {};

/** Bài đã nộp: điểm và phần xem lại bài, tuỳ giáo viên công bố tới đâu. */
export function SubmissionResultView({
  submission,
  onRefresh,
  refreshing,
}: SubmissionResultViewProps) {
  useEffect(() => {
    clearAnswerBackup(submission.id);
  }, [submission.id]);

  const sections = useMemo(
    () => buildSections(submission.review),
    [submission.review]
  );
  const { result } = submission;
  const grading = submission.status === 'submitted';
  // Điểm / đáp án "sau khi phòng kết thúc" mà chưa tới: cho tải lại khi tới giờ.
  const waitingForEnd =
    (!result && submission.scoreVisibility === 'after_end') ||
    (!submission.review.length && submission.answersVisibility === 'after_end');

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <section className="border-ink/10 mx-auto max-w-md rounded-3xl border bg-white px-6 py-8 text-center">
        <span className="bg-ink/10 text-ink mx-auto flex size-12 items-center justify-center rounded-full">
          <CheckCircle2 className="size-6" aria-hidden="true" />
        </span>
        <h1 className="text-graphite mt-4 text-xl font-semibold">Đã nộp bài</h1>
        <p className="text-graphite/70 mt-1 text-sm">{submission.examTitle}</p>

        {submission.autoSubmitted && (
          <p
            role="status"
            className="border-pen/25 bg-pen/5 text-graphite mt-5 flex items-start gap-2 rounded-2xl border px-4 py-3 text-left text-sm"
          >
            <ShieldAlert
              className="text-pen mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            Bài được nộp tự động vì bạn rời khỏi trang làm bài{' '}
            {submission.violationCount} lần, quá số lần phòng thi cho phép.
          </p>
        )}

        {result ? (
          <div className="bg-sheet mt-6 rounded-2xl px-4 py-5">
            <p className="text-graphite/65 text-xs font-medium">Điểm của bạn</p>
            <p className="font-display text-ink mt-1 tabular-nums">
              <span className="text-5xl font-bold">
                {formatScore(result.score)}
              </span>
              <span className="text-graphite/60 ml-1 text-lg font-semibold">
                /{formatScore(result.maxScore)}
              </span>
            </p>
            <p className="text-graphite/70 mt-1 text-sm">
              Đúng hoàn toàn {result.correctCount}/{submission.questionCount}{' '}
              câu
            </p>
          </div>
        ) : (
          <ScorePending
            submission={submission}
            grading={grading}
            className="mt-6"
          />
        )}

        <dl className="border-ink/10 divide-ink/10 mt-6 divide-y rounded-2xl border text-left text-sm">
          <Row label="Phòng thi" value={submission.roomName} />
          <Row label="Mã đề" value={submission.paperCode} />
          <Row
            label="Đã làm"
            value={`${submission.answeredCount}/${submission.questionCount} câu`}
          />
          {submission.submittedAt && (
            <Row
              label="Nộp lúc"
              value={formatDateTime(submission.submittedAt)}
            />
          )}
        </dl>

        {!submission.review.length && (
          <AnswersNote submission={submission} grading={grading} />
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {(grading || waitingForEnd) && (
            <Button
              variant="outline"
              className="border-ink/20 text-ink hover:bg-ink/5"
              onClick={onRefresh}
              disabled={refreshing}
            >
              {refreshing ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : (
                <RotateCw aria-hidden="true" />
              )}
              Tải lại
            </Button>
          )}
          <Button asChild variant="dark">
            <Link to="/dashboard">Về trang tổng quan</Link>
          </Button>
        </div>
      </section>

      {sections.length > 0 && (
        <section aria-labelledby="review-heading" className="space-y-6">
          <div>
            <h2
              id="review-heading"
              className="font-display text-graphite text-lg font-semibold"
            >
              Xem lại bài làm
            </h2>
            <p className="text-graphite/65 mt-0.5 text-sm">
              Thứ tự câu và phương án theo mã đề {submission.paperCode} của bạn.
            </p>
          </div>
          {sections.map((section) => (
            <div key={section.key} className="space-y-3">
              <h3 className="text-ink text-sm font-semibold tracking-wide uppercase">
                {section.title}
              </h3>
              {section.items.map((item) =>
                item.isPassage ? (
                  <ExamQuestionCard
                    key={item.id}
                    question={item}
                    allQuestions={submission.review}
                    answer={undefined}
                    disabled
                    onAnswer={noop}
                  />
                ) : (
                  <ReviewQuestionCard key={item.id} question={item} />
                )
              )}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

function ScorePending({
  submission,
  grading,
  className,
}: {
  submission: Submission;
  grading: boolean;
  className?: string;
}) {
  const text = grading
    ? 'Bài làm đang được chấm.'
    : submission.scoreVisibility === 'never'
      ? 'Giáo viên không công bố điểm cho phòng thi này.'
      : submission.scoreVisibility === 'after_end'
        ? `Điểm được công bố khi phòng thi kết thúc${
            submission.roomEndTime
              ? `, lúc ${formatDateTime(submission.roomEndTime)}`
              : ''
          }.`
        : 'Chưa có điểm.';
  return (
    <p
      className={`bg-sheet text-graphite/80 flex items-start justify-center gap-2 rounded-2xl px-4 py-4 text-sm ${className ?? ''}`}
    >
      <Clock className="text-ink mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {text}
    </p>
  );
}

function AnswersNote({
  submission,
  grading,
}: {
  submission: Submission;
  grading: boolean;
}) {
  if (grading || submission.answersVisibility === 'after_submit') return null;
  return (
    <p className="text-graphite/65 mt-4 text-sm">
      {submission.answersVisibility === 'never'
        ? 'Phòng thi này không công bố đáp án.'
        : 'Đáp án và lời giải được công bố khi phòng thi kết thúc.'}
    </p>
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
