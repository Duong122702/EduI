import { cn } from '@/lib/utils';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';

interface GettingStartedProps {
  hasQuestions: boolean;
}

/** Hiện thay cho "Đề thi gần đây" khi giáo viên chưa có đề nào. */
export function GettingStarted({ hasQuestions }: GettingStartedProps) {
  const steps = [
    {
      title: 'Đưa câu hỏi vào kho',
      body: 'Soạn từng câu, hoặc nhập cả đề từ tệp PDF rồi kiểm tra lại trước khi lưu.',
      done: hasQuestions,
      action: { label: 'Mở ngân hàng câu hỏi', to: '/dashboard/questions' },
    },
    {
      title: 'Ráp đề thi đầu tiên',
      body: 'Chọn môn, thời gian làm bài, rồi lấy câu từ kho theo cấu trúc đề.',
      done: false,
      action: {
        label: 'Tạo đề thi',
        to: '/dashboard/exams',
        state: { createExam: true },
      },
    },
  ];
  const current = steps.findIndex((s) => !s.done);

  return (
    <section
      aria-labelledby="getting-started-heading"
      className="border-ink/10 rounded-2xl border bg-white p-5 md:p-6"
    >
      <h2
        id="getting-started-heading"
        className="font-display text-graphite font-semibold"
      >
        Bắt đầu với ExamEdu
      </h2>
      <p className="text-graphite/70 mt-1 text-sm">
        Hai bước để có đề thi sẵn sàng cho học sinh.
      </p>

      <ol className="mt-5 space-y-3">
        {steps.map((step, i) => {
          const isCurrent = i === current;
          return (
            <li
              key={step.title}
              className={cn(
                'flex gap-4 rounded-xl border p-4',
                isCurrent ? 'border-ink/25 bg-sheet/60' : 'border-ink/10'
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-bold tabular-nums',
                  step.done
                    ? 'bg-ink border-ink text-white'
                    : 'border-ink/30 text-ink'
                )}
              >
                {step.done ? <Check className="size-4" /> : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={cn(
                    'font-semibold',
                    step.done
                      ? 'text-graphite/50 line-through'
                      : 'text-graphite'
                  )}
                >
                  {step.title}
                  {step.done && <span className="sr-only"> (đã xong)</span>}
                </p>
                {!step.done && (
                  <>
                    <p className="text-graphite/70 mt-0.5 text-sm">
                      {step.body}
                    </p>
                    {isCurrent && (
                      <Link
                        to={step.action.to}
                        state={step.action.state}
                        className="bg-ink hover:bg-ink/90 focus-visible:ring-ink/40 mt-3 inline-flex h-9 items-center rounded-lg px-4 text-sm font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                      >
                        {step.action.label}
                      </Link>
                    )}
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
