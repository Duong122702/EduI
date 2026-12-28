import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  DoorClosed,
  Eye,
  EyeOff,
  Pencil,
  Share2,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { ConfirmPopover } from '@/components/shared/confirmPopover';
import { CopyButton } from '@/components/shared/CopyButton';
import {
  DEFAULT_SUBJECT_PATHS,
  getSubjectPaths,
} from '@/constants/subjectPaths';
import { EditRoomSheet } from '@/features/examroom/components/EditRoomSheet';
import { RoomScoreTable } from '@/features/examroom/components/RoomScoreTable';
import { RoomStatusBadge } from '@/features/examroom/components/RoomStatusBadge';
import {
  VISIBILITY_TEXT,
  canCloseRoom,
  canDeleteRoom,
  liveRoomStatus,
  roomCountdown,
  roomShareText,
  shuffleText,
} from '@/features/examroom/roomDisplay';
import { roomErrorKind, useRoom } from '@/hooks/ExamRoom/useRoom';
import { useCloseRoom, useDeleteRoom } from '@/hooks/ExamRoom/useRoomMutations';
import { useNow } from '@/hooks/useNow';
import type { ExamRoomDetail, RoomStatus } from '@/Models/examRoom.model';
import { cn } from '@/lib/utils';
import { apiErrorMessage } from '@/utils/apiErrorMessage';
import { addMinutes, formatDateTime } from '@/utils/dateTime';

const cardClass = 'border-ink/10 rounded-2xl border bg-white p-5';
const cardHeadingClass = 'font-display text-graphite text-base font-semibold';

export const RoomDetail = () => {
  const { roomId } = useParams<{ roomId: string }>();
  const { data: room, isPending, error, refetch } = useRoom(roomId);
  const now = useNow(15_000);

  return (
    <div className="space-y-6 py-2 md:py-4">
      <Link
        to="/dashboard/rooms"
        className="text-graphite/70 hover:text-ink focus-visible:ring-ink/40 inline-flex items-center gap-1.5 rounded text-sm font-medium outline-none focus-visible:ring-2"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Phòng thi
      </Link>

      {room ? (
        <RoomView room={room} now={now} />
      ) : isPending ? (
        <RoomSkeleton />
      ) : (
        <RoomError error={error} onRetry={() => refetch()} />
      )}
    </div>
  );
};

function RoomView({ room, now }: { room: ExamRoomDetail; now: Date }) {
  const status = liveRoomStatus(room, now);
  const countdown = roomCountdown(room, now);
  const subject = getSubjectPaths(room.subject);
  const SubjectIcon = subject.icon;
  const subjectName =
    subject === DEFAULT_SUBJECT_PATHS ? room.subject : subject.name;
  const questionCount = room.papers[0]?.questionCount;
  const [editing, setEditing] = useState<{ status: RoomStatus } | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    if (notice?.kind !== 'success') return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <RoomStatusBadge status={status} />
            {countdown && (
              <p className="text-ink text-sm font-medium">{countdown}</p>
            )}
          </div>
          <h1 className="font-display text-graphite mt-2 text-3xl font-bold tracking-tight">
            {room.name}
          </h1>
          <p className="text-graphite/70 mt-1.5 flex items-start gap-1.5 text-sm">
            <SubjectIcon
              className="text-ink mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span>
              {subjectName}, đề “{room.examTitle}”, {room.duration} phút
              {questionCount !== undefined && `, ${questionCount} câu`}
            </span>
          </p>
        </div>
        <RoomActions
          room={room}
          status={status}
          onEdit={() => {
            setNotice(null);
            setEditing({ status });
          }}
          onNotice={setNotice}
        />
      </header>

      <div aria-live="polite" className="empty:hidden">
        {notice?.kind === 'success' && (
          <p className="border-ink/20 bg-ink/5 text-graphite flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm">
            <CheckCircle2 className="text-ink size-4 shrink-0" />
            {notice.text}
          </p>
        )}
      </div>
      {notice?.kind === 'error' && (
        <div
          role="alert"
          className="border-pen/25 bg-pen/5 text-graphite flex items-start gap-3 rounded-xl border px-4 py-3 text-sm"
        >
          <AlertCircle className="text-pen mt-0.5 size-4 shrink-0" />
          <p className="flex-1">{notice.text}</p>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-graphite/70 hover:text-graphite focus-visible:ring-ink/40 shrink-0 rounded font-medium outline-none hover:underline focus-visible:ring-2"
          >
            Đóng
          </button>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <Credentials room={room} />
          <TimeCard room={room} status={status} now={now} />
          <Participants room={room} status={status} />
        </div>
        <Settings room={room} />
      </div>

      {room.participantCount > 0 && (
        <RoomScoreTable roomId={room.id} status={status} />
      )}

      <EditRoomSheet
        room={editing ? room : null}
        status={editing?.status ?? status}
        onOpenChange={(open) => !open && setEditing(null)}
        onSaved={() =>
          setNotice({ kind: 'success', text: 'Đã lưu thay đổi của phòng.' })
        }
      />
    </>
  );
}

type Notice = { kind: 'success' | 'error'; text: string };

function RoomActions({
  room,
  status,
  onEdit,
  onNotice,
}: {
  room: ExamRoomDetail;
  status: RoomStatus;
  onEdit: () => void;
  onNotice: (notice: Notice | null) => void;
}) {
  const navigate = useNavigate();
  const closeRoom = useCloseRoom(room.id);
  const deleteRoom = useDeleteRoom(room.id, room.examId);
  const busy = closeRoom.isPending || deleteRoom.isPending;
  const doing =
    status === 'ongoing'
      ? Math.max(room.participantCount - room.submittedCount, 0)
      : 0;

  const fail = (action: string) => (error: unknown) =>
    onNotice({
      kind: 'error',
      text: `Chưa ${action} được phòng: ${
        apiErrorMessage(error) ?? 'kiểm tra kết nối mạng rồi thử lại.'
      }`,
    });

  const close = () => {
    onNotice(null);
    closeRoom.mutate(undefined, {
      onSuccess: () =>
        onNotice({
          kind: 'success',
          text: 'Đã đóng phòng. Học sinh không vào phòng được nữa.',
        }),
      onError: fail('đóng'),
    });
  };

  const remove = () => {
    onNotice(null);
    deleteRoom.mutate(undefined, {
      onSuccess: () =>
        navigate('/dashboard/rooms', {
          replace: true,
          state: { deletedRoom: room.name },
        }),
      onError: fail('xoá'),
    });
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        className="border-ink/20 text-ink hover:bg-ink/5 h-10 px-4"
        onClick={onEdit}
        disabled={busy}
      >
        <Pencil />
        Sửa phòng
      </Button>
      {canCloseRoom(status) && (
        <ConfirmPopover
          title="Đóng phòng thi này?"
          description={`${
            doing > 0
              ? `${doing} học sinh đang làm bài sẽ được nộp bài ngay.`
              : 'Học sinh sẽ không vào được phòng này nữa.'
          } Phòng đã đóng không mở lại được.`}
          confirmText="Đóng phòng"
          cancelText="Hủy"
          confirmVariant="dark"
          align="end"
          onConfirm={close}
          disabled={busy}
        >
          <Button
            variant="outline"
            className="border-ink/20 text-ink hover:bg-ink/5 h-10 px-4"
            disabled={busy}
          >
            <DoorClosed />
            {closeRoom.isPending ? 'Đang đóng…' : 'Đóng phòng'}
          </Button>
        </ConfirmPopover>
      )}
      {canDeleteRoom(status, room) && (
        <ConfirmPopover
          title="Xoá phòng thi này?"
          description={`Phòng “${room.name}” và các mã đề của phòng sẽ bị xoá, không khôi phục được.`}
          confirmText="Xoá phòng"
          cancelText="Hủy"
          confirmVariant="destructive"
          align="end"
          onConfirm={remove}
          disabled={busy}
        >
          <Button
            variant="ghost"
            className="text-pen hover:bg-pen/5 hover:text-pen h-10 px-4"
            disabled={busy}
          >
            <Trash2 />
            {deleteRoom.isPending ? 'Đang xoá…' : 'Xoá phòng'}
          </Button>
        </ConfirmPopover>
      )}
    </div>
  );
}

function Credentials({ room }: { room: ExamRoomDetail }) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <section
      aria-label="Thông tin vào phòng"
      className="bg-sheet border-ink/10 rounded-2xl border p-5"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <p className="text-graphite/65 text-xs font-medium">Mã phòng</p>
          <div className="mt-1 flex items-center gap-2">
            <p className="font-display text-ink text-3xl font-bold tracking-[0.18em] tabular-nums">
              {room.roomCode}
            </p>
            <CopyButton value={room.roomCode} label="Sao chép mã phòng" />
          </div>
        </div>
        <div>
          <p className="text-graphite/65 text-xs font-medium">Mật khẩu</p>
          {room.password ? (
            <div className="mt-1 flex items-center gap-2">
              <p
                className="text-graphite min-w-[6ch] font-mono text-2xl font-semibold tracking-wider"
                aria-label={showPassword ? undefined : 'Mật khẩu đang ẩn'}
              >
                {showPassword ? room.password : '••••••'}
              </p>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                onClick={() => setShowPassword((v) => !v)}
                className="border-ink/20 text-ink hover:bg-ink/5"
              >
                {showPassword ? <EyeOff /> : <Eye />}
              </Button>
              <CopyButton value={room.password} label="Sao chép mật khẩu" />
            </div>
          ) : (
            <p className="text-graphite/60 mt-2 text-sm">
              Không có, ai có mã phòng đều vào được.
            </p>
          )}
        </div>
      </div>
      <div className="border-ink/10 mt-5 border-t pt-4">
        <CopyButton
          value={roomShareText(room)}
          label="Sao chép thông tin gửi học sinh"
          showLabel
          icon={<Share2 />}
          className="bg-white"
        />
      </div>
    </section>
  );
}

function TimeCard({
  room,
  status,
  now,
}: {
  room: ExamRoomDetail;
  status: RoomStatus;
  now: Date;
}) {
  const start = new Date(room.startTime);
  const end = new Date(room.endTime);
  const span = end.getTime() - start.getTime();
  // Phòng đã đóng dừng ở mốc đóng; đang thi tính tới giờ hiện tại.
  const progressAt =
    status === 'scheduled'
      ? start
      : status === 'ongoing'
        ? now
        : status === 'closed' && room.closedAt
          ? new Date(room.closedAt)
          : end;
  const progress = Math.min(
    Math.max((progressAt.getTime() - start.getTime()) / span, 0),
    1
  );
  const lateJoin = room.settings.lateJoinMinutes;
  const joinDeadline =
    lateJoin === null
      ? null
      : new Date(
          Math.min(addMinutes(start, lateJoin).getTime(), end.getTime())
        );
  // Phòng luôn mở ít nhất bằng thời lượng làm bài nên mốc này không trước giờ mở.
  const fullTimeUntil = addMinutes(end, -room.duration);

  return (
    <section aria-labelledby="room-time-heading" className={cardClass}>
      <h2 id="room-time-heading" className={cardHeadingClass}>
        Thời gian
      </h2>

      <div className="mt-4">
        <div
          role="progressbar"
          aria-label="Thời gian phòng đã mở"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          className="bg-ink/8 h-2 overflow-hidden rounded-full"
        >
          <div
            className={cn(
              'h-full rounded-full transition-[width] duration-500',
              status === 'ongoing' ? 'bg-ink' : 'bg-graphite/25'
            )}
            style={{ width: `${progress * 100}%` }}
          />
        </div>
        <div className="text-graphite/70 mt-2 flex justify-between gap-4 text-xs tabular-nums">
          <span>Mở {formatDateTime(start)}</span>
          <span className="text-right">
            {status === 'closed' ? 'Dự kiến đóng' : 'Đóng'}{' '}
            {formatDateTime(end)}
          </span>
        </div>
      </div>

      <dl className="mt-5 grid gap-x-4 gap-y-3 text-sm sm:grid-cols-[12rem_1fr]">
        <dt className="text-graphite/65">Thời gian làm bài</dt>
        <dd className="text-graphite">{room.duration} phút</dd>
        <dt className="text-graphite/65">Cho vào phòng đến</dt>
        <dd className="text-graphite tabular-nums">
          {joinDeadline
            ? `${formatDateTime(joinDeadline)} (${lateJoin} phút sau giờ mở)`
            : 'Khi phòng đóng'}
        </dd>
        <dt className="text-graphite/65">Làm đủ giờ nếu vào trước</dt>
        <dd className="text-graphite tabular-nums">
          {formatDateTime(fullTimeUntil)}
        </dd>
        {room.closedAt && (
          <>
            <dt className="text-graphite/65">Đã đóng lúc</dt>
            <dd className="text-graphite tabular-nums">
              {formatDateTime(room.closedAt)}
            </dd>
          </>
        )}
      </dl>
    </section>
  );
}

function Participants({
  room,
  status,
}: {
  room: ExamRoomDetail;
  status: RoomStatus;
}) {
  const notSubmitted = Math.max(room.participantCount - room.submittedCount, 0);

  return (
    <section aria-labelledby="room-students-heading" className={cardClass}>
      <h2 id="room-students-heading" className={cardHeadingClass}>
        Học sinh
      </h2>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        <Stat label="Đã vào phòng" value={room.participantCount} />
        <Stat label="Đã nộp bài" value={room.submittedCount} emphasis />
        <Stat
          label={status === 'ongoing' ? 'Đang làm' : 'Chưa nộp'}
          value={notSubmitted}
        />
      </dl>
      {room.participantCount === 0 && (
        <p className="text-graphite/60 mt-4 text-sm">
          {status === 'scheduled'
            ? `Học sinh vào bằng mã phòng từ ${formatDateTime(room.startTime)}.`
            : status === 'ongoing'
              ? 'Chưa có học sinh nào vào phòng.'
              : 'Không có học sinh nào vào phòng này.'}
        </p>
      )}
    </section>
  );
}

function Stat({
  label,
  value,
  emphasis = false,
}: {
  label: string;
  value: number;
  emphasis?: boolean;
}) {
  return (
    <div className="bg-sheet/70 rounded-xl px-3 py-3 sm:px-4">
      <dt className="text-graphite/65 text-xs font-medium">{label}</dt>
      <dd
        className={cn(
          'font-display mt-1 text-2xl font-bold tabular-nums',
          emphasis ? 'text-ink' : 'text-graphite'
        )}
      >
        {value.toLocaleString('vi-VN')}
      </dd>
    </div>
  );
}

function Settings({ room }: { room: ExamRoomDetail }) {
  const { settings } = room;
  const antiCheat = settings.antiCheat;

  return (
    <section aria-labelledby="room-settings-heading" className={cardClass}>
      <h2 id="room-settings-heading" className={cardHeadingClass}>
        Cấu hình phòng
      </h2>
      <dl className="mt-4 space-y-4 text-sm">
        <SettingRow label={`Mã đề (${room.papers.length})`}>
          <ul aria-label="Mã đề" className="flex flex-wrap gap-1.5">
            {room.papers.map((paper) => (
              <li
                key={paper.id}
                className="border-ink/20 text-ink rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums"
              >
                {paper.paperCode}
              </li>
            ))}
          </ul>
          <p className="text-graphite/60 mt-1.5 text-xs">
            {shuffleText(settings)}
          </p>
        </SettingRow>
        <SettingRow label="Lượt làm">
          {settings.maxAttempts === 1
            ? 'Mỗi học sinh làm một lượt'
            : `Tối đa ${settings.maxAttempts} lượt mỗi học sinh`}
        </SettingRow>
        <SettingRow label="Xem điểm">
          {capitalize(VISIBILITY_TEXT[settings.showScore])}
        </SettingRow>
        <SettingRow label="Xem đáp án">
          {capitalize(VISIBILITY_TEXT[settings.showAnswers])}
        </SettingRow>
        <SettingRow label="Chống gian lận">
          {antiCheat.detectTabSwitch
            ? `Ghi nhận khi rời trang làm bài, tối đa ${antiCheat.maxViolations} lần${
                antiCheat.autoSubmitOnExceed ? ', vượt quá thì tự nộp bài' : ''
              }`
            : 'Tắt'}
        </SettingRow>
      </dl>
    </section>
  );
}

function SettingRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div>
      <dt className="text-graphite/65 text-xs font-medium">{label}</dt>
      <dd className="text-graphite mt-1">{children}</dd>
    </div>
  );
}

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

function RoomSkeleton() {
  return (
    <div aria-busy="true" aria-label="Đang tải phòng thi" className="space-y-6">
      <div className="animate-pulse space-y-3">
        <div className="bg-ink/8 h-5 w-24 rounded-full" />
        <div className="bg-ink/8 h-8 w-2/3 max-w-md rounded" />
        <div className="bg-ink/8 h-4 w-1/2 max-w-sm rounded" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="bg-sheet h-44 animate-pulse rounded-2xl" />
        <div className="bg-sheet h-64 animate-pulse rounded-2xl" />
      </div>
    </div>
  );
}

function RoomError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  const kind = roomErrorKind(error);
  const [title, hint] =
    kind === 'not_found'
      ? [
          'Không tìm thấy phòng thi',
          'Đường dẫn có thể bị sai hoặc phòng không còn nữa.',
        ]
      : kind === 'forbidden'
        ? [
            'Phòng thi này không thuộc tài khoản của bạn',
            'Chỉ giáo viên tạo phòng mới xem được thông tin phòng.',
          ]
        : ['Không tải được phòng thi', 'Kiểm tra kết nối mạng rồi thử lại.'];

  return (
    <div
      role="alert"
      className="border-ink/10 flex flex-col items-center rounded-2xl border px-6 py-16 text-center"
    >
      <AlertCircle className="text-pen size-8" aria-hidden="true" />
      <p className="text-graphite mt-4 font-semibold">{title}</p>
      <p className="text-graphite/70 mt-1 max-w-sm text-sm">{hint}</p>
      <div className="mt-5 flex gap-2">
        {kind === 'other' && (
          <Button
            variant="outline"
            className="border-ink/20 text-ink h-10 px-4"
            onClick={onRetry}
          >
            Thử lại
          </Button>
        )}
        <Button asChild className="bg-ink hover:bg-ink/90 h-10 px-4 text-white">
          <Link to="/dashboard/rooms">Về danh sách phòng</Link>
        </Button>
      </div>
    </div>
  );
}
