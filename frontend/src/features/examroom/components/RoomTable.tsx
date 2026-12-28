import { Link } from 'react-router-dom';
import { ChevronRight, Lock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { CopyButton } from '@/components/shared/CopyButton';
import {
  DEFAULT_SUBJECT_PATHS,
  getSubjectPaths,
} from '@/constants/subjectPaths';
import type { ExamRoom } from '@/Models/examRoom.model';
import { timeRangeLines } from '@/utils/dateTime';
import { liveRoomStatus, roomCountdown } from '../roomDisplay';
import { RoomStatusBadge } from './RoomStatusBadge';

const SKELETON_ROWS = 4;

interface RoomTableProps {
  rooms: ExamRoom[];
  isPending: boolean;
  /** Giờ hiện tại, để trạng thái và đếm ngược tự cập nhật. */
  now: Date;
}

export function RoomTable({ rooms, isPending, now }: RoomTableProps) {
  return (
    <Table className="max-md:block">
      <TableHeader className="max-md:sr-only">
        <TableRow className="border-ink/10 hover:bg-transparent">
          <TableHead className="text-graphite/60 h-11 pl-5 text-xs font-medium">
            Phòng thi
          </TableHead>
          <TableHead className="text-graphite/60 h-11 w-36 text-xs font-medium">
            Mã phòng
          </TableHead>
          <TableHead className="text-graphite/60 h-11 w-56 text-xs font-medium">
            Thời gian mở
          </TableHead>
          <TableHead className="text-graphite/60 h-11 w-32 text-xs font-medium">
            Trạng thái
          </TableHead>
          <TableHead className="text-graphite/60 h-11 w-28 text-xs font-medium">
            Học sinh
          </TableHead>
          <TableHead className="h-11 w-28 pr-5">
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
                <TableCell colSpan={6} className="px-5 py-5 max-md:block">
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
          : rooms.map((room) => (
              <RoomRow key={room.id} room={room} now={now} />
            ))}
      </TableBody>
    </Table>
  );
}

function RoomRow({ room, now }: { room: ExamRoom; now: Date }) {
  const subject = getSubjectPaths(room.subject);
  const SubjectIcon = subject.icon;
  const subjectName =
    subject === DEFAULT_SUBJECT_PATHS ? room.subject : subject.name;
  const status = liveRoomStatus(room, now);
  const countdown = roomCountdown(room, now);
  const detailPath = `/dashboard/rooms/${room.id}`;

  return (
    <TableRow className="border-ink/5 hover:bg-sheet/60 max-md:grid max-md:grid-cols-[1fr_auto] max-md:gap-x-3 max-md:gap-y-3 max-md:p-4 max-md:[grid-template-areas:'room_status'_'code_code'_'time_time'_'students_action']">
      <TableCell className="py-4 pl-5 whitespace-normal max-md:p-0 max-md:[grid-area:room]">
        <div className="flex items-start gap-3">
          <span className="bg-sheet text-ink flex size-10 shrink-0 items-center justify-center rounded-lg">
            <SubjectIcon aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            <Link
              to={detailPath}
              className="text-graphite hover:text-ink focus-visible:ring-ink/40 rounded leading-snug font-semibold outline-none hover:underline focus-visible:ring-2"
            >
              {room.name}
            </Link>
            <p className="text-graphite/60 mt-0.5 text-xs">
              {subjectName}, đề “{room.examTitle}”, {room.duration} phút
            </p>
          </div>
        </div>
      </TableCell>
      <TableCell className="py-4 max-md:p-0 max-md:[grid-area:code]">
        <div className="flex items-center gap-1.5">
          <span className="text-graphite/60 text-sm md:hidden">Mã phòng: </span>
          <span className="text-ink font-semibold tracking-[0.12em] tabular-nums">
            {room.roomCode}
          </span>
          <CopyButton
            value={room.roomCode}
            label={`Sao chép mã phòng ${room.roomCode}`}
            className="size-7 border-transparent"
          />
        </div>
        {room.password && (
          <p className="text-graphite/60 mt-0.5 flex items-center gap-1 text-xs max-md:hidden">
            <Lock aria-hidden="true" className="size-3" />
            Có mật khẩu
          </p>
        )}
      </TableCell>
      <TableCell className="py-4 whitespace-normal max-md:p-0 max-md:[grid-area:time]">
        <p className="text-graphite text-sm tabular-nums">
          {timeRangeLines(room.startTime, room.endTime).map((line) => (
            <span key={line} className="block">
              {line}
            </span>
          ))}
        </p>
        {countdown && (
          <p className="text-ink mt-0.5 text-xs font-medium">{countdown}</p>
        )}
      </TableCell>
      <TableCell className="py-4 max-md:justify-self-end max-md:p-0 max-md:[grid-area:status]">
        <RoomStatusBadge status={status} />
      </TableCell>
      <TableCell className="py-4 text-sm tabular-nums max-md:self-center max-md:p-0 max-md:[grid-area:students]">
        {room.participantCount === 0 ? (
          <span className="text-graphite/50">Chưa ai vào</span>
        ) : (
          <span className="text-graphite">
            {room.submittedCount}/{room.participantCount}{' '}
            <span className="text-graphite/60">đã nộp</span>
          </span>
        )}
      </TableCell>
      <TableCell className="py-4 pr-5 text-right max-md:p-0 max-md:[grid-area:action]">
        <Button
          asChild
          variant="outline"
          size="sm"
          className="border-ink/20 text-ink hover:bg-ink/5"
        >
          <Link to={detailPath} aria-label={`Xem chi tiết phòng ${room.name}`}>
            Chi tiết
            <ChevronRight />
          </Link>
        </Button>
      </TableCell>
    </TableRow>
  );
}
