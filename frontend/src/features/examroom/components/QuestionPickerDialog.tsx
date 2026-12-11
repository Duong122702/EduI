import { useEffect, useState } from 'react';
import { Check, Loader2, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { LevelPips } from '@/features/questionbank/components/LevelPips';
import { useQuestions } from '@/hooks/Question/useQuestion';
import { cn } from '@/lib/utils';
import type { Question } from '@/Models/questions.model';
import type { ExamPart } from '@/utils/examStructure';
import { ContentRenderer } from './ContentRenderer';

const PAGE_STEP = 20;
const MAX_PAGE_SIZE = 100; // giới hạn page_size của /questions/get_all

interface QuestionPickerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subject: string;
  part: ExamPart | null;
  /** Các câu đã chọn của phần đang mở. */
  selected: Question[];
  onToggle: (question: Question) => void;
}

export function QuestionPickerDialog({
  open,
  onOpenChange,
  subject,
  part,
  selected,
  onToggle,
}: QuestionPickerDialogProps) {
  const [search, setSearch] = useState('');
  const [content, setContent] = useState('');
  const [pageSize, setPageSize] = useState(PAGE_STEP);

  useEffect(() => {
    const timer = setTimeout(() => {
      setContent(search.trim());
      setPageSize(PAGE_STEP);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  // Mỗi lần mở cho một phần khác thì bắt đầu lại từ đầu danh sách.
  useEffect(() => {
    if (open) {
      setSearch('');
      setContent('');
      setPageSize(PAGE_STEP);
    }
  }, [open, part?.type]);

  const { data, isPending } = useQuestions({
    subject,
    question_type: part?.type,
    is_passage: false,
    content,
    page: 1,
    page_size: pageSize,
  });

  const questions = data?.data.data?.questions ?? [];
  const total = data?.data.data?.total ?? 0;
  const selectedIds = new Set(selected.map((q) => q.id));
  const limit = part?.limit ?? 0;
  const isFull = selected.length >= limit;
  const canLoadMore = questions.length < total && pageSize < MAX_PAGE_SIZE;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 rounded-2xl p-0 sm:max-w-2xl">
        <DialogHeader className="border-ink/10 gap-1 border-b px-6 pt-6 pb-4 text-left">
          <DialogTitle className="font-display text-graphite text-lg font-semibold">
            Chọn câu cho Phần {part?.numeral}
          </DialogTitle>
          <DialogDescription className="text-graphite/70 text-sm">
            {part?.name}, môn {subject}. Phần này có tối đa {limit} câu.
          </DialogDescription>
          <div className="relative mt-3">
            <Search
              aria-hidden="true"
              className="text-graphite/50 pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo nội dung câu hỏi"
              aria-label="Tìm theo nội dung câu hỏi"
              className="border-ink/15 bg-sheet/60 focus-visible:border-ink/40 focus-visible:ring-ink/15 h-10 rounded-full pl-10 text-sm"
            />
          </div>
        </DialogHeader>

        <div className="min-h-48 flex-1 overflow-y-auto px-3 py-3">
          {isPending ? (
            <div className="text-graphite/70 flex items-center justify-center gap-2 py-12 text-sm">
              <Loader2 className="size-4 animate-spin" />
              Đang tải câu hỏi…
            </div>
          ) : questions.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-graphite font-semibold">
                {content
                  ? `Không có câu nào chứa “${content}”`
                  : `Ngân hàng chưa có câu ${part?.type} môn ${subject}`}
              </p>
              <p className="text-graphite/70 mx-auto mt-1 max-w-sm text-sm">
                {content
                  ? 'Thử một từ khóa ngắn hơn.'
                  : 'Thêm câu ở trang Ngân hàng câu hỏi, hoặc nhập cả đề từ tệp PDF.'}
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {questions.map((question) => {
                const isSelected = selectedIds.has(question.id);
                const isBlocked = !isSelected && isFull;
                return (
                  <li key={question.id}>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      disabled={isBlocked}
                      title={
                        isBlocked
                          ? `Phần ${part?.numeral} đã đủ ${limit} câu. Bỏ một câu để chọn câu khác.`
                          : undefined
                      }
                      onClick={() => onToggle(question)}
                      className={cn(
                        'focus-visible:ring-ink/40 flex w-full items-start gap-3 rounded-xl px-3 py-3 text-left transition-colors outline-none focus-visible:ring-2',
                        isSelected ? 'bg-ink/5' : 'hover:bg-sheet',
                        isBlocked && 'cursor-not-allowed opacity-45'
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2',
                          isSelected
                            ? 'border-ink bg-ink text-white'
                            : 'border-ink/30'
                        )}
                      >
                        {isSelected && <Check className="size-3" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="text-graphite line-clamp-3 block max-h-24 overflow-hidden text-sm leading-relaxed [&_.katex-display]:my-0 [&_.katex-display]:text-left">
                          <ContentRenderer content={question.content} block />
                        </span>
                        <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                          <LevelPips level={question.level} />
                          {question.topic && (
                            <span className="text-graphite/60 text-xs">
                              {question.topic}
                            </span>
                          )}
                          {question.parentId && (
                            <span
                              className="text-graphite/60 text-xs"
                              title="Đoạn văn chung của câu này sẽ được tự động thêm vào đề"
                            >
                              Có đoạn văn chung đi kèm
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {canLoadMore && !isPending && (
            <div className="flex justify-center py-2">
              <Button
                variant="ghost"
                className="text-ink"
                onClick={() =>
                  setPageSize((size) =>
                    Math.min(size + PAGE_STEP, MAX_PAGE_SIZE)
                  )
                }
              >
                Xem thêm câu ({questions.length}/{total})
              </Button>
            </div>
          )}
        </div>

        <DialogFooter className="border-ink/10 mx-0 mb-0 flex-row items-center justify-between rounded-b-2xl border-t bg-white px-6 py-4 sm:justify-between">
          <p className="text-graphite text-sm tabular-nums" aria-live="polite">
            Đã chọn <strong>{selected.length}</strong>/{limit} câu
          </p>
          <Button
            className="bg-ink hover:bg-ink/90 h-10 px-5 text-white"
            onClick={() => onOpenChange(false)}
          >
            Xong
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
