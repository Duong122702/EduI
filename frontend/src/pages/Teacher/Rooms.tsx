import { useEffect, useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import { AlertCircle, CheckCircle2, FileText, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Pagination } from '@/components/shared/Pagination';
import { RoomTable } from '@/features/examroom/components/RoomTable';
import { ROOM_STATUS_LABEL } from '@/features/examroom/roomDisplay';
import { useRooms } from '@/hooks/ExamRoom/useRooms';
import { useNow } from '@/hooks/useNow';
import type { RoomStatus } from '@/Models/examRoom.model';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 400;

const STATUS_FILTERS: RoomStatus[] = [
  'ongoing',
  'scheduled',
  'ended',
  'closed',
];

interface RoomsLocationState {
  /** Trang đề thi gửi kèm tên đề khi mở danh sách phòng của một đề. */
  examTitle?: string;
  /** Trang chi tiết gửi kèm tên phòng vừa xoá. */
  deletedRoom?: string;
}

const chipClass =
  'border-ink/12 text-graphite/80 hover:border-ink/30 focus-visible:ring-ink/40 aria-pressed:border-ink aria-pressed:bg-ink/5 aria-pressed:text-ink h-8 shrink-0 rounded-full border px-3 text-sm outline-none focus-visible:ring-2';

type ParamChanges = Record<string, string | undefined>;

/** Bản sao query string với các khoá đã đổi; giá trị rỗng thì xoá khoá. */
function withParams(prev: URLSearchParams, changes: ParamChanges) {
  const next = new URLSearchParams(prev);
  for (const [key, value] of Object.entries(changes)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return next;
}

function parseStatus(value: string | null): RoomStatus | undefined {
  return STATUS_FILTERS.find((status) => status === value);
}

export const Rooms = () => {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const status = parseStatus(searchParams.get('status'));
  const search = searchParams.get('q') ?? '';
  const examId = searchParams.get('examId') ?? undefined;
  const page = Math.max(
    1,
    Number.parseInt(searchParams.get('page') ?? '', 10) || 1
  );

  const locationState = location.state as RoomsLocationState | null;

  // Tên phòng vừa xoá: báo một lần rồi bỏ khỏi state điều hướng, để tải lại
  // trang không báo lại.
  const navigate = useNavigate();
  const [deletedRoom, setDeletedRoom] = useState(
    locationState?.deletedRoom ?? null
  );
  useEffect(() => {
    if (!locationState?.deletedRoom) return;
    navigate(`${location.pathname}${location.search}`, {
      replace: true,
      state: { examTitle: locationState.examTitle },
    });
  }, [locationState, location.pathname, location.search, navigate]);
  useEffect(() => {
    if (!deletedRoom) return;
    const timer = setTimeout(() => setDeletedRoom(null), 5000);
    return () => clearTimeout(timer);
  }, [deletedRoom]);
  const updateParams = (changes: ParamChanges, replace = false) =>
    setSearchParams((prev) => withParams(prev, changes), {
      replace,
      state: locationState,
    });

  // Ô tìm kiếm gõ tự do, URL chỉ đổi sau khi ngừng gõ.
  const [searchInput, setSearchInput] = useState(search);
  const [syncedSearch, setSyncedSearch] = useState(search);
  if (search !== syncedSearch) {
    // URL đổi từ bên ngoài (nút quay lại, link mã phòng…)
    setSyncedSearch(search);
    setSearchInput(search);
  }
  useEffect(() => {
    if (searchInput === search) return;
    const timer = setTimeout(
      () =>
        setSearchParams(
          (prev) => withParams(prev, { q: searchInput, page: undefined }),
          { replace: true, state: locationState }
        ),
      SEARCH_DEBOUNCE_MS
    );
    return () => clearTimeout(timer);
  }, [searchInput, search, setSearchParams, locationState]);

  const { data, isPending, isError, refetch } = useRooms({
    page,
    pageSize: PAGE_SIZE,
    status,
    search,
    examId,
  });
  const now = useNow();

  const rooms = data?.rooms ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const isFiltered = Boolean(status || search.trim() || examId);
  const examTitle = locationState?.examTitle ?? rooms[0]?.examTitle;

  const clearFilters = () => {
    setSearchInput('');
    updateParams({
      status: undefined,
      q: undefined,
      examId: undefined,
      page: undefined,
    });
  };

  return (
    <div className="space-y-6 py-2 md:py-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-xl">
          <h1 className="font-display text-graphite text-3xl font-bold tracking-tight">
            Phòng thi
          </h1>
          <p className="text-graphite/70 mt-1.5 text-sm leading-relaxed">
            Mã phòng, giờ mở và số học sinh đã nộp bài của các phòng bạn đã tạo.
            Muốn tạo phòng mới, chốt đề ở trang Đề thi rồi bấm Tạo phòng thi.
          </p>
        </div>
        <Button
          asChild
          variant="outline"
          className="border-ink/20 text-ink hover:bg-ink/5 h-10 px-4"
        >
          <Link to="/dashboard/exams">
            <FileText />
            Tới trang đề thi
          </Link>
        </Button>
      </header>

      <div aria-live="polite" className="empty:hidden">
        {deletedRoom && (
          <p className="border-ink/20 bg-ink/5 text-graphite flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm">
            <CheckCircle2 className="text-ink size-4 shrink-0" />
            Đã xoá phòng “{deletedRoom}”.
          </p>
        )}
      </div>

      <section
        aria-labelledby="room-list-heading"
        className="border-ink/10 rounded-2xl border bg-white"
      >
        <div className="border-ink/10 space-y-3 border-b p-4 md:px-5">
          <div className="flex flex-wrap items-center gap-3">
            <h2
              id="room-list-heading"
              className="font-display text-graphite mr-auto text-base font-semibold"
            >
              Phòng thi của bạn
              {!isPending && !isError && (
                <span className="text-graphite/60 ml-2 text-sm font-normal tabular-nums">
                  {total.toLocaleString('vi-VN')} phòng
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
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm theo tên hoặc mã phòng"
                aria-label="Tìm theo tên hoặc mã phòng"
                className="border-ink/15 bg-sheet/60 focus-visible:border-ink/40 focus-visible:ring-ink/15 h-10 rounded-full pl-10 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Lọc theo trạng thái"
              className="flex flex-wrap gap-2"
            >
              <button
                type="button"
                aria-pressed={!status}
                className={chipClass}
                onClick={() =>
                  updateParams({ status: undefined, page: undefined })
                }
              >
                Tất cả
              </button>
              {STATUS_FILTERS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={status === value}
                  className={chipClass}
                  onClick={() =>
                    updateParams({ status: value, page: undefined })
                  }
                >
                  {ROOM_STATUS_LABEL[value]}
                </button>
              ))}
            </div>
            {examId && (
              <span className="border-ink/20 bg-sheet text-graphite inline-flex h-8 max-w-full items-center gap-1 rounded-full border pr-1 pl-3 text-sm">
                <span className="truncate">Đề “{examTitle ?? 'đã chọn'}”</span>
                <button
                  type="button"
                  onClick={() =>
                    updateParams({ examId: undefined, page: undefined })
                  }
                  aria-label="Bỏ lọc theo đề"
                  title="Bỏ lọc theo đề"
                  className="text-graphite/60 hover:text-graphite focus-visible:ring-ink/40 shrink-0 rounded-full p-1 outline-none hover:bg-white focus-visible:ring-2"
                >
                  <X className="size-3.5" />
                </button>
              </span>
            )}
          </div>
        </div>

        {isError && !data ? (
          <div
            role="alert"
            className="flex flex-col items-center px-6 py-16 text-center"
          >
            <AlertCircle className="text-pen size-8" aria-hidden="true" />
            <p className="text-graphite mt-4 font-semibold">
              Không tải được danh sách phòng thi
            </p>
            <p className="text-graphite/70 mt-1 text-sm">
              Kiểm tra kết nối mạng rồi thử lại.
            </p>
            <Button
              variant="outline"
              className="border-ink/20 text-ink mt-5 h-10 px-4"
              onClick={() => refetch()}
            >
              Thử lại
            </Button>
          </div>
        ) : !isPending && rooms.length === 0 ? (
          <EmptyState isFiltered={isFiltered} onClear={clearFilters} />
        ) : (
          <RoomTable rooms={rooms} isPending={isPending} now={now} />
        )}

        {!isPending && total > 0 && (
          <nav
            aria-label="Phân trang"
            className="border-ink/10 flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3"
          >
            <p className="text-graphite/70 text-sm tabular-nums">
              {from}–{to} trong {total.toLocaleString('vi-VN')} phòng
            </p>
            <Pagination
              page={page}
              totalPages={totalPages}
              onPageChange={(next) =>
                updateParams({ page: next > 1 ? String(next) : undefined })
              }
            />
          </nav>
        )}
      </section>
    </div>
  );
};

function EmptyState({
  isFiltered,
  onClear,
}: {
  isFiltered: boolean;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <EmptyDoor />
      {isFiltered ? (
        <>
          <p className="text-graphite mt-5 font-semibold">
            Không có phòng nào khớp bộ lọc
          </p>
          <p className="text-graphite/70 mt-1 max-w-sm text-sm">
            Thử bỏ bớt điều kiện lọc hoặc tìm bằng mã phòng.
          </p>
          <Button
            variant="outline"
            className="border-ink/20 text-ink mt-5 h-10 px-4"
            onClick={onClear}
          >
            <X />
            Bỏ lọc
          </Button>
        </>
      ) : (
        <>
          <p className="text-graphite mt-5 font-semibold">
            Bạn chưa tạo phòng thi nào
          </p>
          <p className="text-graphite/70 mt-1 max-w-sm text-sm">
            Chốt một đề ở trang Đề thi, rồi bấm Tạo phòng thi để có mã phòng gửi
            học sinh.
          </p>
          <Button
            asChild
            className="bg-ink hover:bg-ink/90 mt-5 h-10 px-4 text-white"
          >
            <Link to="/dashboard/exams">
              <FileText />
              Tới trang đề thi
            </Link>
          </Button>
        </>
      )}
    </div>
  );
}

/** Cánh cửa khép, ô mã phòng còn trống. */
function EmptyDoor({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 80"
      className={cn('text-ink/25 h-16 w-13', className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
    >
      <rect x="10" y="4" width="44" height="72" rx="4" />
      <rect x="18" y="14" width="28" height="10" rx="2" />
      <circle cx="44" cy="46" r="2.5" />
      <path d="M4 76h56" />
    </svg>
  );
}
