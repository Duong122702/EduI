import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DEFAULT_SUBJECT_PATHS,
  getSubjectPaths,
} from '@/constants/subjectPaths';
import type { Exam, ExamStatus } from '@/Models/exams.model';
import { ConfirmPopover } from '@/components/shared/confirmPopover';
import { cn } from '@/lib/utils';
import type { ExamParamPayload } from '@/schemas/payload/examParamPayload.type';
import { DoorOpen, ListChecks, Plus, Search, Stamp, X } from 'lucide-react';
import { Pagination } from '@/components/shared/Pagination';
import { Link } from 'react-router-dom';
import { StructureMeter } from './StructureMeter';

interface ExamRoomTableProps {
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  params: ExamParamPayload;
  setParams: React.Dispatch<React.SetStateAction<ExamParamPayload>>;
  exams: Exam[];
  totalExams: number;
  isPending: boolean;
  onCreate: () => void;
  onViewQuestions: (exam: Exam) => void;
  /** Chốt đề (draft -> published) để tạo được phòng thi. */
  onPublish: (exam: Exam) => void;
  /** Đề đang được chốt (khoá nút của dòng đó). */
  publishingId: string | null;
  onCreateRoom: (exam: Exam) => void;
}

const STATUS_BADGE: Record<ExamStatus, { label: string; className: string }> = {
  draft: {
    label: 'Bản nháp',
    className: 'border-graphite/20 text-graphite/70',
  },
  published: { label: 'Đã chốt', className: 'border-ink/30 bg-ink/5 text-ink' },
  archived: {
    label: 'Lưu trữ',
    className: 'border-graphite/15 text-graphite/50',
  },
};

const SKELETON_ROWS = 4;
const MAX_ROOM_CHIPS = 2;

const formatDate = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
};

export const ExamRoomTable = ({
  searchQuery,
  setSearchQuery,
  exams,
  totalExams,
  isPending,
  params,
  setParams,
  onCreate,
  onViewQuestions,
  onPublish,
  publishingId,
  onCreateRoom,
}: ExamRoomTableProps) => {
  const page = params.page || 1;
  const pageSize = params.page_size || 10;
  const totalPages = Math.max(Math.ceil(totalExams / pageSize), 1);
  const from = totalExams === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalExams);
  const isSearching = searchQuery.trim() !== '';

  const handleChangePage = (newPage: number) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setParams((prev) => ({ ...prev, page: newPage }));
    }
  };

  return (
    <section
      aria-labelledby="exam-list-heading"
      className="border-ink/10 rounded-2xl border bg-white"
    >
      <div className="border-ink/10 flex flex-wrap items-center gap-3 border-b p-4 md:px-5">
        <h2
          id="exam-list-heading"
          className="font-display text-graphite mr-auto text-base font-semibold"
        >
          Đề thi của bạn
          {!isPending && (
            <span className="text-graphite/60 ml-2 text-sm font-normal tabular-nums">
              {totalExams.toLocaleString('vi-VN')} đề
            </span>
          )}
        </h2>
        <div className="relative w-full sm:w-80">
          <Search
            aria-hidden="true"
            className="text-graphite/50 pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên đề"
            aria-label="Tìm theo tên đề"
            className="border-ink/15 bg-sheet/60 focus-visible:border-ink/40 focus-visible:ring-ink/15 h-10 rounded-full pl-10 text-sm"
          />
        </div>
      </div>

      {!isPending && exams.length === 0 ? (
        <div className="flex flex-col items-center px-6 py-16 text-center">
          <EmptyPaper />
          {isSearching ? (
            <>
              <p className="text-graphite mt-5 font-semibold">
                Không có đề nào có tên chứa “{searchQuery.trim()}”
              </p>
              <p className="text-graphite/70 mt-1 max-w-sm text-sm">
                Thử một từ khóa ngắn hơn.
              </p>
              <Button
                variant="outline"
                className="border-ink/20 text-ink mt-5 h-10 px-4"
                onClick={() => setSearchQuery('')}
              >
                <X />
                Xóa tìm kiếm
              </Button>
            </>
          ) : (
            <>
              <p className="text-graphite mt-5 font-semibold">
                Bạn chưa có đề thi nào
              </p>
              <p className="text-graphite/70 mt-1 max-w-sm text-sm">
                Ráp đề từ câu hỏi trong ngân hàng, hoặc nhập nguyên một đề từ
                tệp PDF.
              </p>
              <Button
                className="bg-ink hover:bg-ink/90 mt-5 h-10 px-4 text-white"
                onClick={onCreate}
              >
                <Plus />
                Tạo đề thi
              </Button>
            </>
          )}
        </div>
      ) : (
        <Table className="max-md:block md:min-w-200 md:table-fixed">
          <TableHeader className="max-md:hidden">
            <TableRow className="border-ink/10 hover:bg-transparent">
              <TableHead className="text-graphite/60 h-11 pl-5 text-xs font-medium">
                Đề thi
              </TableHead>
              <TableHead className="text-graphite/60 h-11 w-52 text-xs font-medium">
                Số câu theo cấu trúc đề
              </TableHead>
              <TableHead className="text-graphite/60 h-11 w-28 text-xs font-medium">
                Thời gian
              </TableHead>
              <TableHead className="text-graphite/60 h-11 w-48 text-xs font-medium">
                Phòng thi đang dùng
              </TableHead>
              <TableHead className="h-11 w-72 pr-5">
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
                    <TableCell colSpan={5} className="px-5 py-5 max-md:block">
                      <div className="flex animate-pulse items-center gap-4">
                        <div className="bg-ink/8 size-10 rounded-lg" />
                        <div className="flex-1 space-y-2">
                          <div className="bg-ink/8 h-3 w-1/2 rounded" />
                          <div className="bg-ink/8 h-3 w-1/4 rounded" />
                        </div>
                        <div className="bg-ink/8 h-3 w-40 rounded" />
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              : exams.map((exam) => {
                  const subject = getSubjectPaths(exam.subject);
                  const SubjectIcon = subject.icon;
                  const subjectName =
                    subject === DEFAULT_SUBJECT_PATHS
                      ? exam.subject
                      : subject.name;
                  const rooms = (exam.roomCodes ?? []).filter(
                    (code): code is string => Boolean(code)
                  );
                  const createdAt = formatDate(exam.createdAt);
                  return (
                    <TableRow
                      key={exam.id}
                      className="border-ink/5 hover:bg-sheet/60 max-md:grid max-md:grid-cols-[1fr_auto] max-md:gap-x-3 max-md:gap-y-4 max-md:p-4 max-md:[grid-template-areas:'exam_exam'_'meter_meter'_'duration_rooms'_'actions_actions']"
                    >
                      <TableCell className="py-4 pl-5 whitespace-normal max-md:p-0 max-md:[grid-area:exam]">
                        <div className="flex items-start gap-3">
                          <span className="bg-sheet text-ink flex size-10 shrink-0 items-center justify-center rounded-lg">
                            <SubjectIcon
                              aria-hidden="true"
                              className="size-5"
                            />
                          </span>
                          <div className="min-w-0">
                            <p className="text-graphite leading-snug font-semibold">
                              {exam.title}
                              <StatusBadge status={exam.status} />
                            </p>
                            <p className="text-graphite/60 mt-0.5 text-xs">
                              {subjectName}
                              {createdAt && `, tạo ngày ${createdAt}`}
                            </p>
                            {exam.description && (
                              <p className="text-graphite/70 mt-1 line-clamp-1 text-sm">
                                {exam.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="py-4 max-md:p-0 max-md:[grid-area:meter]">
                        <StructureMeter
                          subject={exam.subject}
                          count={exam.questionCount}
                          className="max-md:w-full"
                        />
                      </TableCell>
                      <TableCell className="text-graphite py-4 text-sm tabular-nums max-md:p-0 max-md:[grid-area:duration]">
                        <span className="text-graphite/60 md:hidden">
                          Thời gian:{' '}
                        </span>
                        {exam.duration} phút
                      </TableCell>
                      <TableCell className="py-4 whitespace-normal max-md:justify-self-end max-md:p-0 max-md:[grid-area:rooms]">
                        {rooms.length === 0 ? (
                          <span className="text-graphite/50 text-sm">
                            Chưa dùng
                          </span>
                        ) : (
                          <ul
                            aria-label="Mã phòng thi"
                            className="flex flex-wrap items-center gap-1.5 max-md:justify-end"
                          >
                            {rooms.slice(0, MAX_ROOM_CHIPS).map((code) => (
                              <li key={code}>
                                <Link
                                  to={`/dashboard/rooms?q=${encodeURIComponent(code)}`}
                                  aria-label={`Xem phòng ${code}`}
                                  className="border-ink/20 text-ink hover:border-ink/50 hover:bg-ink/5 focus-visible:ring-ink/40 block rounded-md border px-2 py-0.5 text-xs font-semibold tracking-wide tabular-nums outline-none focus-visible:ring-2"
                                >
                                  {code}
                                </Link>
                              </li>
                            ))}
                            {rooms.length > MAX_ROOM_CHIPS && (
                              <li>
                                <Link
                                  to={`/dashboard/rooms?examId=${exam.id}`}
                                  state={{ examTitle: exam.title }}
                                  title={rooms.slice(MAX_ROOM_CHIPS).join(', ')}
                                  className="text-graphite/70 hover:text-ink focus-visible:ring-ink/40 block rounded px-1 py-0.5 text-xs underline-offset-2 outline-none hover:underline focus-visible:ring-2"
                                >
                                  +{rooms.length - MAX_ROOM_CHIPS} phòng
                                </Link>
                              </li>
                            )}
                          </ul>
                        )}
                      </TableCell>
                      <TableCell className="py-4 pr-5 max-md:p-0 max-md:[grid-area:actions]">
                        <div className="flex justify-end gap-2 max-md:grid max-md:grid-cols-2">
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-ink/20 text-ink hover:bg-ink/5"
                            onClick={() => onViewQuestions(exam)}
                          >
                            <ListChecks />
                            Xem câu hỏi
                          </Button>
                          {exam.status === 'draft' && (
                            <ConfirmPopover
                              title="Chốt đề này?"
                              description="Đề đã chốt mới tạo được phòng thi. Khi đề đã dùng trong phòng thi, câu hỏi của đề sẽ bị khoá."
                              confirmText="Chốt đề"
                              cancelText="Hủy"
                              side="left"
                              onConfirm={() => onPublish(exam)}
                              disabled={publishingId === exam.id}
                            >
                              <Button
                                size="sm"
                                disabled={publishingId === exam.id}
                                className="bg-ink hover:bg-ink/90 text-white"
                              >
                                <Stamp />
                                {publishingId === exam.id
                                  ? 'Đang chốt…'
                                  : 'Chốt đề'}
                              </Button>
                            </ConfirmPopover>
                          )}
                          {exam.status === 'published' && (
                            <Button
                              size="sm"
                              className="bg-ink hover:bg-ink/90 text-white"
                              onClick={() => onCreateRoom(exam)}
                            >
                              <DoorOpen />
                              Tạo phòng thi
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
          </TableBody>
        </Table>
      )}

      {!isPending && totalExams > 0 && (
        <nav
          aria-label="Phân trang"
          className="border-ink/10 flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3"
        >
          <p className="text-graphite/70 text-sm tabular-nums">
            {from}–{to} trong {totalExams.toLocaleString('vi-VN')} đề
          </p>
          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={handleChangePage}
          />
        </nav>
      )}
    </section>
  );
};

function StatusBadge({ status }: { status: ExamStatus }) {
  const badge = STATUS_BADGE[status] ?? STATUS_BADGE.draft;
  return (
    <span
      className={cn(
        'ml-2 inline-block rounded-full border px-2 py-px align-[2px] text-[11px] font-medium whitespace-nowrap',
        badge.className
      )}
    >
      {badge.label}
    </span>
  );
}

/** Tờ đề trống: vài dòng kẻ và một hàng ô chưa tô. */
function EmptyPaper() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 80"
      className="text-ink/25 h-16 w-13"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <rect x="4" y="4" width="56" height="72" rx="6" />
      <path d="M16 20h32M16 30h24" />
      {[0, 1, 2, 3].map((i) => (
        <circle key={i} cx={18 + i * 9.5} cy={52} r={3.5} />
      ))}
    </svg>
  );
}
