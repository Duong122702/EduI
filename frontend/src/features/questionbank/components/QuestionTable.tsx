import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Select,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { GetQuestionsParams } from '@/schemas/payload/questionParamPayload.type';
import type { QuestionTableProps } from '@/types/QuestionType/questionTableProps.type';
import { ContentRenderer } from '@/features/examroom/components/ContentRenderer';
import { useDeleteQuestion } from '@/hooks/Question/useDeleteQuestion';
import { ConfirmPopover } from '@/components/shared/confirmPopover';
import { QUESTION_TYPES, SUBJECTS_IN_EXAM } from '@/constants/examConfig';
import { QUESTION_LEVELS } from '@/constants/levelScale';
import { DEFAULT_SUBJECT_PATHS, SUBJECT_PATHS } from '@/constants/subjectPaths';
import { LevelPips } from './LevelPips';
import { cn } from '@/lib/utils';

const ALL = 'all';
const PASSAGE = 'passage';

type FilterKey = 'subject' | 'level' | 'question_type';

const FILTERS: {
  key: FilterKey;
  label: string;
  allLabel: string;
  options: { value: string; label: string }[];
}[] = [
  {
    key: 'subject',
    label: 'Môn học',
    allLabel: 'Mọi môn',
    options: Object.values(SUBJECTS_IN_EXAM).map((s) => ({
      value: s,
      label: s,
    })),
  },
  {
    key: 'level',
    label: 'Mức độ',
    allLabel: 'Mọi mức độ',
    options: QUESTION_LEVELS.map((l) => ({ value: l, label: l })),
  },
  {
    key: 'question_type',
    label: 'Dạng câu',
    allLabel: 'Mọi dạng câu',
    options: [
      QUESTION_TYPES.MULTIPLE_CHOICE,
      QUESTION_TYPES.TRUE_FALSE,
      QUESTION_TYPES.SHORT_ANSWER,
    ]
      .map((t) => ({ value: t, label: t }))
      .concat({ value: PASSAGE, label: 'Đoạn văn chung' }),
  },
];

const subjectConfig = (subject: string) => {
  const key = Object.keys(SUBJECT_PATHS).find(
    (k) => k.toLowerCase() === subject?.toLowerCase()
  );
  return key ? SUBJECT_PATHS[key] : DEFAULT_SUBJECT_PATHS;
};

const SKELETON_ROWS = 5;

export const QuestionTable = ({
  onClick,
  data,
  isPending,
  params,
  setParams,
  searchTerm,
  setSearchTerm,
  onEdit,
}: QuestionTableProps) => {
  const questions = data?.data?.data.questions ?? [];
  const total = data?.data?.data?.total ?? 0;
  const page = params.page || 1;
  const pageSize = params.page_size || 10;
  const totalPages = Math.max(Math.ceil(total / pageSize), 1);
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  const hasFilters = Boolean(
    searchTerm || params.subject || params.level || params.question_type
  );

  const { mutate: deleteQuestion } = useDeleteQuestion();

  const handleFilterChange = (key: keyof GetQuestionsParams, value: string) => {
    setParams((prev) => ({
      ...prev,
      [key]: value === ALL ? '' : value,
      page: 1,
    }));
  };

  const clearFilters = () => {
    setSearchTerm('');
    setParams((prev) => ({
      ...prev,
      subject: '',
      level: '',
      question_type: '',
      content: '',
      page: 1,
    }));
  };

  const handlePageChange = (newPage: number) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setParams((prev) => ({ ...prev, page: newPage }));
    }
  };

  return (
    <section
      aria-labelledby="question-list-heading"
      className="border-ink/10 rounded-2xl border bg-white"
    >
      <h2 id="question-list-heading" className="sr-only">
        Danh sách câu hỏi
      </h2>

      {/* Tìm kiếm và bộ lọc */}
      <div className="border-ink/10 flex flex-wrap items-center gap-2 border-b p-4 md:px-5">
        <div className="relative min-w-60 flex-1">
          <Search
            aria-hidden="true"
            className="text-graphite/50 pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
          />
          <Input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo nội dung câu hỏi"
            aria-label="Tìm theo nội dung câu hỏi"
            className="border-ink/15 bg-sheet/60 focus-visible:border-ink/40 focus-visible:ring-ink/15 h-10 rounded-full pl-10 text-sm"
          />
        </div>

        {FILTERS.map((filter) => {
          const value = (params[filter.key] as string) || ALL;
          return (
            <Select
              key={filter.key}
              value={value}
              onValueChange={(val) => handleFilterChange(filter.key, val)}
            >
              <SelectTrigger
                aria-label={filter.label}
                className={cn(
                  'border-ink/15 focus-visible:border-ink/40 focus-visible:ring-ink/15 h-10! w-auto min-w-36 rounded-full bg-white px-4 text-sm',
                  value !== ALL && 'border-ink/40 bg-ink/5 text-ink font-medium'
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value={ALL}>{filter.allLabel}</SelectItem>
                {filter.options.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          );
        })}

        {hasFilters && (
          <Button
            variant="ghost"
            className="text-graphite/70 h-10 px-3"
            onClick={clearFilters}
          >
            <X />
            Xóa bộ lọc
          </Button>
        )}
      </div>

      {/* Danh sách */}
      {!isPending && questions.length === 0 ? (
        <div className="flex flex-col items-center px-6 py-16 text-center">
          <EmptyMark />
          {hasFilters ? (
            <>
              <p className="text-graphite mt-5 font-semibold">
                Không có câu hỏi nào khớp bộ lọc
              </p>
              <p className="text-graphite/70 mt-1 max-w-sm text-sm">
                Thử từ khóa ngắn hơn hoặc bỏ bớt điều kiện lọc.
              </p>
              <Button
                variant="outline"
                className="border-ink/20 text-ink mt-5 h-10 px-4"
                onClick={clearFilters}
              >
                Xóa bộ lọc
              </Button>
            </>
          ) : (
            <>
              <p className="text-graphite mt-5 font-semibold">
                Kho chưa có câu hỏi nào
              </p>
              <p className="text-graphite/70 mt-1 max-w-sm text-sm">
                Soạn câu hỏi đầu tiên, hoặc nhập cả một đề từ tệp PDF bằng nút
                “Nhập từ PDF” ở trên.
              </p>
              <Button
                className="bg-ink hover:bg-ink/90 mt-5 h-10 px-4 text-white"
                onClick={onClick}
              >
                <Plus />
                Thêm câu hỏi
              </Button>
            </>
          )}
        </div>
      ) : (
        <Table className="max-md:block md:min-w-190 md:table-fixed">
          <TableHeader className="max-md:hidden">
            <TableRow className="border-ink/10 hover:bg-transparent">
              <TableHead className="text-graphite/60 h-11 w-56 pl-5 text-xs font-medium">
                Môn học
              </TableHead>
              <TableHead className="text-graphite/60 h-11 text-xs font-medium">
                Nội dung
              </TableHead>
              <TableHead className="text-graphite/60 h-11 w-36 text-xs font-medium">
                Dạng câu
              </TableHead>
              <TableHead className="text-graphite/60 h-11 w-44 text-xs font-medium">
                Mức độ
              </TableHead>
              <TableHead className="h-11 w-24 pr-5">
                <span className="sr-only">Thao tác</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="max-md:block">
            {isPending
              ? Array.from({ length: SKELETON_ROWS }, (_, i) => (
                  <TableRow
                    key={i}
                    className="border-ink/5 hover:bg-transparent max-md:block"
                  >
                    <TableCell colSpan={5} className="px-5 py-4 max-md:block">
                      <div className="flex animate-pulse items-center gap-4">
                        <div className="bg-sheet size-9 rounded-lg" />
                        <div className="bg-sheet h-3 w-24 rounded" />
                        <div className="bg-sheet h-3 flex-1 rounded" />
                        <div className="bg-sheet h-3 w-20 rounded" />
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              : questions.map((question) => {
                  const subject = subjectConfig(question.subject);
                  const SubjectIcon = subject.icon;
                  return (
                    <TableRow
                      key={question.id}
                      className="group border-ink/5 hover:bg-sheet/60 align-top max-md:grid max-md:grid-cols-[1fr_auto] max-md:gap-x-3 max-md:gap-y-3 max-md:p-4 max-md:[grid-template-areas:'subject_actions'_'content_content'_'type_level']"
                    >
                      <TableCell className="py-4 pl-5 whitespace-normal max-md:p-0 max-md:[grid-area:subject]">
                        <div className="flex items-start gap-3">
                          <span className="bg-sheet text-ink flex size-9 shrink-0 items-center justify-center rounded-lg">
                            <SubjectIcon
                              aria-hidden="true"
                              className="size-4"
                            />
                          </span>
                          <div className="min-w-0 pt-0.5">
                            <p className="text-graphite text-sm font-medium whitespace-nowrap">
                              {question.subject || subject.name}
                            </p>
                            {question.topic && (
                              <p className="text-graphite/60 mt-0.5 line-clamp-2 text-xs">
                                {question.topic}
                              </p>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="py-4 whitespace-normal max-md:p-0 max-md:[grid-area:content]">
                        <div className="text-graphite line-clamp-3 max-h-24 overflow-hidden text-sm leading-relaxed [&_.katex-display]:my-0 [&_.katex-display]:text-left">
                          <ContentRenderer
                            content={question.content}
                            block={true}
                          />
                        </div>
                      </TableCell>
                      <TableCell className="text-graphite py-4 pt-[1.35rem] text-sm whitespace-nowrap max-md:p-0 max-md:[grid-area:type]">
                        {question.isPassage
                          ? 'Đoạn văn chung'
                          : question.questionType}
                      </TableCell>
                      <TableCell className="py-4 pt-[1.35rem] max-md:justify-self-end max-md:p-0 max-md:[grid-area:level]">
                        <LevelPips level={question.level} />
                      </TableCell>
                      <TableCell className="py-3.5 pr-5 max-md:-mt-1 max-md:-mr-2 max-md:p-0 max-md:[grid-area:actions]">
                        <div className="flex items-center justify-end gap-0.5">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Sửa câu hỏi"
                            title="Sửa"
                            className="text-graphite/50 hover:text-ink hover:bg-white"
                            onClick={() => onEdit(question)}
                          >
                            <Pencil />
                          </Button>
                          <ConfirmPopover
                            title={
                              question.isPassage
                                ? 'Xóa đoạn văn chung này?'
                                : 'Xóa câu hỏi này?'
                            }
                            description={
                              question.isPassage
                                ? 'Các câu hỏi con thuộc đoạn văn cũng bị xóa. Không xóa được nếu có câu đang nằm trong đề thi. Không thể hoàn tác.'
                                : 'Không xóa được nếu câu hỏi đang nằm trong đề thi. Không thể hoàn tác.'
                            }
                            onConfirm={() => deleteQuestion(question.id)}
                            confirmText="Xóa"
                            confirmVariant="destructive"
                            cancelText="Hủy"
                            side="left"
                          >
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Xóa câu hỏi"
                              title="Xóa"
                              className="text-graphite/50 hover:text-pen hover:bg-pen/5"
                            >
                              <Trash2 />
                            </Button>
                          </ConfirmPopover>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
          </TableBody>
        </Table>
      )}

      {!isPending && total > 0 && (
        <nav
          aria-label="Phân trang"
          className="border-ink/10 flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3"
        >
          <p className="text-graphite/70 text-sm tabular-nums">
            {from}–{to} trong {total.toLocaleString('vi-VN')} câu
          </p>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Trang trước"
              disabled={page <= 1}
              onClick={() => handlePageChange(page - 1)}
            >
              <ChevronLeft />
            </Button>
            <span className="text-graphite min-w-20 text-center text-sm tabular-nums">
              Trang {page}/{totalPages}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Trang sau"
              disabled={page >= totalPages}
              onClick={() => handlePageChange(page + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </nav>
      )}
    </section>
  );
};

/** Ô trắc nghiệm trống, gợi ý "chưa có gì để tô". */
function EmptyMark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 40"
      className="text-ink/25 h-10 w-30"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      {[0, 1, 2, 3].map((i) => (
        <circle key={i} cx={15 + i * 30} cy={20} r={11} />
      ))}
    </svg>
  );
}

export default QuestionTable;
