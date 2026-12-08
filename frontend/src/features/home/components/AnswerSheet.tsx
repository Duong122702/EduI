import type { CSSProperties } from 'react';

const OPTIONS = ['A', 'B', 'C', 'D'] as const;

// Mỗi câu: đáp án học sinh tô và đáp án đúng (chỉ số trong OPTIONS).
const QUESTIONS: { chosen: number; correct: number }[] = [
  { chosen: 0, correct: 0 },
  { chosen: 2, correct: 2 },
  { chosen: 1, correct: 1 },
  { chosen: 3, correct: 3 },
  { chosen: 0, correct: 0 },
  { chosen: 1, correct: 1 },
  { chosen: 3, correct: 1 },
  { chosen: 2, correct: 2 },
  { chosen: 1, correct: 1 },
  { chosen: 0, correct: 0 },
];

const START_MS = 500;
const STEP_MS = 120;
const GRADE_MS = START_MS + QUESTIONS.length * STEP_MS + 300;

const score = QUESTIONS.filter((q) => q.chosen === q.correct).length;

const delay = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

function QuestionRow({ index }: { index: number }) {
  const { chosen, correct } = QUESTIONS[index];
  const isWrong = chosen !== correct;

  return (
    <li className="flex items-center gap-3">
      <span className="text-graphite/60 w-5 text-right text-xs font-semibold tabular-nums">
        {index + 1}
      </span>
      <div className="flex gap-1.5">
        {OPTIONS.map((label, optionIndex) => {
          const isChosen = optionIndex === chosen;
          const isMissedCorrect = isWrong && optionIndex === correct;
          return (
            <span
              key={label}
              className="border-graphite/25 text-graphite/45 relative flex h-6 w-6 items-center justify-center rounded-full border text-[10px] font-semibold"
            >
              {label}
              {isChosen && (
                <span
                  className="sheet-fill bg-graphite absolute inset-0.5 rounded-full"
                  style={delay(START_MS + index * STEP_MS)}
                />
              )}
              {isMissedCorrect && (
                <svg
                  className="pointer-events-none absolute -inset-1 h-8 w-8"
                  viewBox="0 0 32 32"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    pathLength={1}
                    className="sheet-draw stroke-pen"
                    style={delay(GRADE_MS)}
                    d="M16 2.5c7.6 0 13.4 5.8 13.2 13.6C29 23.7 23 29.6 15.6 29.4 8 29.2 2.6 23.4 2.7 15.8 2.8 8.4 8.6 2.2 16.4 2.9"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              )}
            </span>
          );
        })}
      </div>
    </li>
  );
}

function AnswerSheet() {
  const half = Math.ceil(QUESTIONS.length / 2);

  return (
    <figure
      className="relative mx-auto w-full max-w-md"
      aria-label={`Phiếu trả lời trắc nghiệm được chấm tự động: ${score} trên ${QUESTIONS.length} điểm`}
    >
      {/* Tờ giấy phía sau tạo cảm giác một xấp phiếu */}
      <div
        className="border-ink/10 bg-sheet absolute inset-0 translate-x-3 translate-y-3 rotate-2 rounded-lg border"
        aria-hidden="true"
      />
      <div className="border-ink/15 relative rounded-lg border bg-white p-6 shadow-[0_24px_48px_-24px_rgba(11,79,74,0.35)] sm:p-8 lg:-rotate-1">
        <div className="border-ink/15 flex items-start justify-between gap-4 border-b border-dashed pb-4">
          <div>
            <p className="text-ink text-base font-bold">
              Phiếu trả lời trắc nghiệm
            </p>
            <p className="text-graphite/60 mt-1 text-sm">
              Kiểm tra 15 phút, Toán 12
            </p>
          </div>
          <div className="border-ink/20 rounded-md border px-2.5 py-1 text-right">
            <p className="text-graphite/60 text-[11px]">Mã đề</p>
            <p className="text-ink text-sm font-bold tabular-nums">132</p>
          </div>
        </div>

        <dl className="text-graphite grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 py-4 text-sm">
          <dt className="text-graphite/60">Họ và tên</dt>
          <dd className="font-medium">Nguyễn Minh Anh</dd>
          <dt className="text-graphite/60">Lớp</dt>
          <dd className="font-medium">12A3</dd>
        </dl>

        <div className="grid grid-cols-2 gap-x-6">
          <ol className="space-y-2.5">
            {QUESTIONS.slice(0, half).map((_, i) => (
              <QuestionRow key={i} index={i} />
            ))}
          </ol>
          <ol className="space-y-2.5">
            {QUESTIONS.slice(half).map((_, i) => (
              <QuestionRow key={i + half} index={i + half} />
            ))}
          </ol>
        </div>

        <div className="border-ink/15 mt-6 flex items-end justify-between border-t border-dashed pt-4">
          <p className="text-graphite/60 text-sm">
            Chấm tự động khi nộp bài
          </p>
          <div
            className="sheet-stamp text-pen relative -mt-10 -mr-2 flex h-20 w-24 -rotate-6 items-center justify-center"
            style={delay(GRADE_MS + 250)}
          >
            <svg
              className="absolute inset-0 h-full w-full"
              viewBox="0 0 96 80"
              fill="none"
              aria-hidden="true"
            >
              <path
                pathLength={1}
                className="sheet-draw stroke-pen"
                style={delay(GRADE_MS + 250)}
                d="M50 6C74 4 92 18 90 40c-2 22-22 35-46 34C20 73 5 59 6 39 7 19 26 7 54 8"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
            <span className="text-4xl leading-none font-bold italic">
              {score}
            </span>
            <span className="mt-3 ml-0.5 text-sm font-semibold italic">
              /{QUESTIONS.length}
            </span>
          </div>
        </div>
      </div>
    </figure>
  );
}

export default AnswerSheet;
