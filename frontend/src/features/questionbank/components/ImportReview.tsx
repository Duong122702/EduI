import { Button } from '@/components/ui/Button';
import { ExtractedQuestionList } from '@/components/shared/ExtractedQuestionList';
import type { ExtractedQuestion } from '@/api/exam/extractExamPdf.api';
import { Check, FileText, Loader2 } from 'lucide-react';

interface ImportReviewProps {
  fileName: string;
  subject: string;
  questions: ExtractedQuestion[];
  onChange: (next: ExtractedQuestion[]) => void;
  onCancel: () => void;
  onConfirm: () => void;
  isConfirming: boolean;
  hasError: boolean;
}

/** Bước kiểm tra câu hỏi trích từ PDF trước khi lưu vào kho. */
export function ImportReview({
  fileName,
  subject,
  questions,
  onChange,
  onCancel,
  onConfirm,
  isConfirming,
  hasError,
}: ImportReviewProps) {
  const questionCount = questions.filter((q) => !q.isPassage).length;
  const passageCount = questions.length - questionCount;

  return (
    <section
      aria-labelledby="import-review-heading"
      className="border-ink/15 overflow-hidden rounded-2xl border bg-white"
    >
      <div className="border-ink/10 bg-sheet flex flex-wrap items-center justify-between gap-4 border-b px-5 py-4 md:px-6">
        <div className="flex min-w-0 items-start gap-3">
          <div className="text-ink border-ink/15 flex size-10 shrink-0 items-center justify-center rounded-xl border bg-white">
            <FileText className="size-5" />
          </div>
          <div className="min-w-0">
            <h2
              id="import-review-heading"
              className="text-graphite font-semibold"
            >
              Kiểm tra {questionCount} câu hỏi trước khi lưu
            </h2>
            <p className="text-graphite/70 mt-0.5 text-sm">
              Từ tệp {fileName ? `“${fileName}”` : 'PDF'}
              {subject && `, môn ${subject}`}
              {passageCount > 0 && `, có ${passageCount} đoạn văn chung`}. Sửa
              trực tiếp trên từng câu nếu cần.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="ghost"
            className="text-graphite/80 h-10 px-4"
            onClick={onCancel}
            disabled={isConfirming}
          >
            Bỏ qua tệp này
          </Button>
          <Button
            className="bg-ink hover:bg-ink/90 h-10 px-4 text-white"
            onClick={onConfirm}
            disabled={isConfirming}
          >
            {isConfirming ? <Loader2 className="animate-spin" /> : <Check />}
            {isConfirming ? 'Đang lưu…' : `Lưu ${questionCount} câu vào kho`}
          </Button>
        </div>
      </div>

      {hasError && (
        <p
          role="alert"
          className="border-pen/20 bg-pen/5 text-pen border-b px-5 py-3 text-sm md:px-6"
        >
          Chưa lưu được câu hỏi. Kiểm tra kết nối rồi bấm lưu lại.
        </p>
      )}

      <div className="max-h-[640px] overflow-y-auto p-4 md:p-5">
        <ExtractedQuestionList questions={questions} onChange={onChange} />
      </div>
    </section>
  );
}
