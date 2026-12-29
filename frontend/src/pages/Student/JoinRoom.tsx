import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Clock,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
  Trophy,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  DEFAULT_SUBJECT_PATHS,
  getSubjectPaths,
} from '@/constants/subjectPaths';
import { RoomStatusBadge } from '@/features/examroom/components/RoomStatusBadge';
import { JoinCodeForm } from '@/features/studentexam/components/JoinCodeForm';
import { leaveRuleText } from '@/features/studentexam/leaveRules';
import {
  apiErrorCode,
  normalizeRoomCode,
  useJoinRoom,
  useRoomLookup,
} from '@/hooks/StudentExam/useStudentRoom';
import { useNow } from '@/hooks/useNow';
import type { RoomStatus } from '@/Models/examRoom.model';
import type { RoomLookup } from '@/Models/studentExam.model';
import { cn } from '@/lib/utils';
import { apiErrorMessage } from '@/utils/apiErrorMessage';
import {
  formatDateTime,
  formatMinutes,
  formatSpan,
  minutesBetween,
  timeRangeLines,
} from '@/utils/dateTime';

const cardClass = 'border-ink/10 rounded-2xl border bg-white';

/** /dashboard/join và /dashboard/join/:roomCode */
export const JoinRoom = () => {
  const { roomCode: rawCode } = useParams<{ roomCode?: string }>();
  const roomCode = rawCode ? normalizeRoomCode(rawCode) : undefined;

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-2 md:py-4">
      {roomCode ? (
        <>
          <Link
            to="/dashboard/join"
            className="text-graphite/70 hover:text-ink focus-visible:ring-ink/40 inline-flex items-center gap-1.5 rounded text-sm font-medium outline-none focus-visible:ring-2"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Nhập mã khác
          </Link>
          <RoomLookupView key={roomCode} roomCode={roomCode} />
        </>
      ) : (
        <section className={cn(cardClass, 'p-6 sm:p-8')}>
          <h1 className="text-graphite text-xl font-semibold sm:text-2xl">
            Vào phòng thi
          </h1>
          <p className="text-graphite/70 mt-1 text-sm">
            Nhập mã phòng giáo viên gửi cho bạn. Bạn sẽ xem được thông tin phòng
            trước khi bắt đầu làm bài.
          </p>
          <JoinCodeForm className="mt-6" />
        </section>
      )}
    </div>
  );
};

function RoomLookupView({ roomCode }: { roomCode: string }) {
  const {
    data: room,
    isPending,
    error,
    refetch,
    dataUpdatedAt,
  } = useRoomLookup(roomCode);

  if (room) {
    return (
      <RoomCard
        room={room}
        clockOffsetMs={Date.parse(room.serverTime) - dataUpdatedAt}
      />
    );
  }
  if (isPending) {
    return (
      <div
        className={cn(
          cardClass,
          'text-graphite/60 flex items-center gap-2 p-6'
        )}
      >
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Đang tìm phòng {roomCode}…
      </div>
    );
  }
  const notFound = apiErrorCode(error) === 'ROOM_NOT_FOUND';
  return (
    <section className={cn(cardClass, 'p-6')}>
      <div className="flex items-start gap-3">
        <AlertCircle className="text-pen mt-0.5 size-5 shrink-0" />
        <div>
          <h1 className="text-graphite font-semibold">
            {notFound
              ? `Không có phòng thi nào mã ${roomCode}`
              : 'Chưa tải được thông tin phòng'}
          </h1>
          <p className="text-graphite/70 mt-0.5 text-sm">
            {notFound
              ? 'Kiểm tra lại mã giáo viên gửi, chú ý các ký tự dễ nhầm.'
              : (apiErrorMessage(error) ??
                'Kiểm tra kết nối mạng rồi thử lại.')}
          </p>
        </div>
      </div>
      {notFound ? (
        <JoinCodeForm className="mt-5" size="md" />
      ) : (
        <Button variant="dark" className="mt-4" onClick={() => refetch()}>
          Thử lại
        </Button>
      )}
    </section>
  );
}

function liveStatus(room: RoomLookup, now: Date): RoomStatus {
  if (room.status === 'closed') return 'closed';
  if (now < new Date(room.startTime)) return 'scheduled';
  if (now < new Date(room.endTime)) return 'ongoing';
  return 'ended';
}

function RoomCard({
  room,
  clockOffsetMs,
}: {
  room: RoomLookup;
  clockOffsetMs: number;
}) {
  const navigate = useNavigate();
  const localNow = useNow(room.status === 'scheduled' ? 1_000 : 15_000);
  // Giờ theo server: đồng hồ máy học sinh lệch thì nút vẫn bật đúng giờ.
  const now = new Date(localNow.getTime() + clockOffsetMs);
  const status = liveStatus(room, now);
  const subject = getSubjectPaths(room.subject);
  const SubjectIcon = subject.icon;
  const subjectName =
    subject === DEFAULT_SUBJECT_PATHS ? room.subject : subject.name;
  const [timeLine, ...moreTimeLines] = timeRangeLines(
    room.startTime,
    room.endTime
  );

  return (
    <article className={cardClass}>
      <header className="border-ink/10 border-b p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium',
              subject.badgeStyle
            )}
          >
            <SubjectIcon className="size-3.5" aria-hidden="true" />
            {subjectName}
          </span>
          <RoomStatusBadge status={status} />
        </div>
        <h1 className="text-graphite mt-3 text-xl font-semibold sm:text-2xl">
          {room.examTitle}
        </h1>
        <p className="text-graphite/70 mt-1 text-sm">
          {room.name} · Mã phòng{' '}
          <span className="text-ink font-semibold tracking-wider">
            {room.roomCode}
          </span>
        </p>
      </header>

      <dl className="grid gap-x-6 gap-y-4 p-6 sm:grid-cols-2">
        <Fact label="Thời gian mở phòng">
          {timeLine}
          {moreTimeLines.map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </Fact>
        <Fact label="Thời gian làm bài">{formatMinutes(room.duration)}</Fact>
        <Fact label="Số câu">{room.questionCount} câu</Fact>
        <Fact label="Số lượt làm">
          {room.maxAttempts === 1
            ? 'Một lượt'
            : `${room.maxAttempts} lượt (đã nộp ${room.attemptsUsed})`}
        </Fact>
        {room.antiCheat && (
          <div className="sm:col-span-2">
            <dt className="text-graphite/60 text-xs font-medium">
              Rời trang làm bài
            </dt>
            <dd className="text-graphite mt-0.5 text-sm">
              Chuyển tab, thu nhỏ cửa sổ hay mở ứng dụng khác đều được ghi nhận.{' '}
              {leaveRuleText(room.antiCheat)}
            </dd>
          </div>
        )}
      </dl>

      <div className="border-ink/10 border-t p-6">
        <JoinAction
          room={room}
          status={status}
          now={now}
          onResume={(id) => navigate(`/exam/${id}`)}
        />
      </div>
    </article>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-graphite/60 text-xs font-medium">{label}</dt>
      <dd className="text-graphite mt-0.5 text-sm font-semibold">{children}</dd>
    </div>
  );
}

function Notice({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'warn';
  children: ReactNode;
}) {
  const Icon = tone === 'warn' ? AlertCircle : Info;
  return (
    <p
      className={cn(
        'flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm leading-relaxed',
        tone === 'warn'
          ? 'border-pen/25 bg-pen/5 text-graphite'
          : 'border-ink/15 bg-sheet text-graphite'
      )}
    >
      <Icon
        className={cn(
          'mt-0.5 size-4 shrink-0',
          tone === 'warn' ? 'text-pen' : 'text-ink'
        )}
        aria-hidden="true"
      />
      <span>{children}</span>
    </p>
  );
}

interface JoinActionProps {
  room: RoomLookup;
  status: RoomStatus;
  now: Date;
  onResume: (submissionId: string) => void;
}

function JoinAction(props: JoinActionProps) {
  const { room } = props;
  const resultId = room.activeSubmissionId ? null : room.lastSubmissionId;
  return (
    <div className="space-y-4">
      <JoinActionBody {...props} />
      {resultId && (
        <Button
          asChild
          variant="outline"
          className="border-ink/20 text-ink hover:bg-ink/5"
        >
          <Link to={`/exam/${resultId}`}>
            <Trophy className="size-4" aria-hidden="true" />
            Xem kết quả bài đã nộp
          </Link>
        </Button>
      )}
    </div>
  );
}

function JoinActionBody({ room, status, now, onResume }: JoinActionProps) {
  if (room.activeSubmissionId) {
    const id = room.activeSubmissionId;
    return (
      <div className="space-y-4">
        <Notice>
          Bạn đang làm dở bài này. Đồng hồ vẫn chạy kể cả khi bạn rời trang.
        </Notice>
        <Button variant="dark" size="xl" onClick={() => onResume(id)}>
          Tiếp tục làm bài
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    );
  }
  if (status === 'closed') {
    return <Notice tone="warn">Giáo viên đã đóng phòng thi này.</Notice>;
  }
  if (status === 'ended') {
    return (
      <Notice tone="warn">
        Phòng thi đã kết thúc lúc {formatDateTime(room.endTime)}.
      </Notice>
    );
  }
  if (room.attemptsUsed >= room.maxAttempts) {
    return (
      <Notice>
        {room.maxAttempts === 1
          ? 'Bạn đã nộp bài của phòng thi này.'
          : `Bạn đã dùng hết ${room.maxAttempts} lượt làm bài của phòng này.`}
      </Notice>
    );
  }
  if (status === 'scheduled') {
    return (
      <div className="space-y-4">
        <p className="text-graphite flex items-center gap-2 text-sm">
          <Clock className="text-ink size-4" aria-hidden="true" />
          Phòng mở lúc {formatDateTime(room.startTime)}, còn{' '}
          <span className="font-semibold tabular-nums">
            {formatSpan(minutesBetween(now, new Date(room.startTime)))}
          </span>
          .
        </p>
        <Button variant="dark" size="xl" disabled>
          Chưa tới giờ vào phòng
        </Button>
      </div>
    );
  }
  if (now > new Date(room.joinDeadline)) {
    return (
      <Notice tone="warn">
        Đã quá giờ vào phòng. Phòng chỉ nhận học sinh vào trước{' '}
        {formatDateTime(room.joinDeadline)}.
      </Notice>
    );
  }
  return <JoinForm room={room} now={now} />;
}

function JoinForm({ room, now }: { room: RoomLookup; now: Date }) {
  const join = useJoinRoom(room.roomCode);
  const passwordId = useId();
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [missing, setMissing] = useState(false);

  const code = apiErrorCode(join.error);
  const passwordError = missing
    ? 'Nhập mật khẩu phòng giáo viên gửi cho bạn.'
    : code === 'WRONG_PASSWORD' || code === 'TOO_MANY_PASSWORD_ATTEMPTS'
      ? apiErrorMessage(join.error)
      : undefined;
  const otherError =
    join.error && !passwordError
      ? (apiErrorMessage(join.error) ??
        'Chưa vào được phòng. Kiểm tra kết nối mạng rồi thử lại.')
      : undefined;

  const minutesLeftInRoom = minutesBetween(now, new Date(room.endTime));
  const shortened = minutesLeftInRoom < room.duration;
  const lateDeadline = new Date(room.joinDeadline) < new Date(room.endTime);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (room.requiresPassword && !password.trim()) {
      setMissing(true);
      return;
    }
    setMissing(false);
    join.mutate(password.trim() || undefined);
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {room.requiresPassword && (
        <div>
          <label
            htmlFor={passwordId}
            className="text-graphite mb-1.5 flex items-center gap-1.5 text-sm font-medium"
          >
            <Lock className="size-3.5" aria-hidden="true" />
            Mật khẩu phòng
          </label>
          <div className="relative max-w-xs">
            <input
              id={passwordId}
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="off"
              maxLength={64}
              aria-invalid={passwordError ? true : undefined}
              aria-describedby={
                passwordError ? `${passwordId}-error` : undefined
              }
              className={cn(
                'border-ink/20 focus:border-ink focus-visible:ring-ink/20 text-graphite h-11 w-full rounded-xl border bg-white pr-11 pl-3 outline-none focus-visible:ring-2',
                passwordError && 'border-pen'
              )}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              className="text-graphite/50 hover:text-ink focus-visible:ring-ink/40 absolute top-1/2 right-1.5 -translate-y-1/2 rounded-lg p-1.5 outline-none focus-visible:ring-2"
            >
              {showPassword ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
          {passwordError && (
            <p
              id={`${passwordId}-error`}
              role="alert"
              className="text-pen mt-1.5 text-sm"
            >
              {passwordError}
            </p>
          )}
        </div>
      )}

      {shortened ? (
        <Notice tone="warn">
          Phòng đóng lúc {formatDateTime(room.endTime)}: bạn chỉ còn khoảng{' '}
          {formatSpan(minutesLeftInRoom)} làm bài thay vì{' '}
          {formatMinutes(room.duration)}.
        </Notice>
      ) : (
        <Notice>
          Bấm vào phòng là bắt đầu tính giờ: bạn có{' '}
          {formatMinutes(room.duration)} làm bài. Câu trả lời được lưu tự động,
          hết giờ bài sẽ tự nộp.
          {lateDeadline &&
            ` Phòng nhận học sinh vào trước ${formatDateTime(room.joinDeadline)}.`}
        </Notice>
      )}

      {otherError && (
        <p
          role="alert"
          className="border-pen/25 bg-pen/5 text-graphite flex items-start gap-2 rounded-xl border px-4 py-3 text-sm"
        >
          <AlertCircle className="text-pen mt-0.5 size-4 shrink-0" />
          {otherError}
        </p>
      )}

      <Button type="submit" variant="dark" size="xl" disabled={join.isPending}>
        {join.isPending && <Loader2 className="size-4 animate-spin" />}
        {join.isPending
          ? 'Đang vào phòng…'
          : room.attemptsUsed > 0
            ? `Làm lượt ${room.attemptsUsed + 1}/${room.maxAttempts}`
            : 'Vào phòng thi'}
        {!join.isPending && (
          <ArrowRight className="size-4" aria-hidden="true" />
        )}
      </Button>
    </form>
  );
}
