import { useState } from 'react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useUpdateRoom } from '@/hooks/ExamRoom/useRoomMutations';
import type {
  ExamRoomDetail,
  RoomStatus,
  UpdateRoomPayload,
} from '@/Models/examRoom.model';
import { apiErrorMessage } from '@/utils/apiErrorMessage';
import { fromLocalInputValue, toLocalInputValue } from '@/utils/dateTime';
import {
  SETTINGS_FIELDS,
  settingsFromForm,
  settingsToForm,
  type RoomFormValues,
} from '../schemas/RoomForm.schema';
import { roomLocks } from '../roomDisplay';
import { RoomForm, type RoomFormField } from './RoomForm';
import { RoomStatusBadge } from './RoomStatusBadge';

interface EditRoomSheetProps {
  /** Phòng cần sửa; null = đóng. */
  room: ExamRoomDetail | null;
  /** Trạng thái lúc mở form (quyết định phần nào bị khoá). */
  status: RoomStatus;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}

const LOCK_REASON: Record<RoomStatus, string | undefined> = {
  scheduled: undefined,
  ongoing: 'Phòng đang thi nên phần này không đổi được.',
  ended: 'Phòng đã kết thúc nên phần này không đổi được.',
  closed: 'Phòng đã đóng nên phần này không đổi được.',
};

const INTRO: Record<RoomStatus, string> = {
  scheduled: 'Phòng chưa bắt đầu nên sửa được mọi thứ.',
  ongoing:
    'Phòng đang thi: đổi được tên, mật khẩu, giới hạn vào muộn, cách xem kết quả, và kéo dài giờ kết thúc.',
  ended:
    'Phòng đã kết thúc: chỉ đổi được tên và cách học sinh xem kết quả. Muốn thi lại thì tạo phòng mới.',
  closed:
    'Phòng đã đóng: chỉ đổi được tên và cách học sinh xem kết quả. Muốn thi lại thì tạo phòng mới.',
};

/** Giờ có ở form (datetime-local) làm tròn xuống phút. */
const toMinute = (iso: string) =>
  fromLocalInputValue(toLocalInputValue(new Date(iso)));

export function EditRoomSheet({
  room,
  status,
  onOpenChange,
  onSaved,
}: EditRoomSheetProps) {
  // Mỗi lần mở là một form mới, lấy giá trị hiện tại của phòng. Giữ phòng
  // đang hiện trong lúc tấm đóng lại.
  const [session, setSession] = useState({
    room,
    open: !!room,
    key: 0,
  });
  if (!!room !== session.open) {
    setSession({
      room: room ?? session.room,
      open: !!room,
      key: room ? session.key + 1 : session.key,
    });
  }

  return (
    <Sheet open={!!room} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 bg-white p-0 sm:max-w-xl"
      >
        {session.room && (
          <EditRoomBody
            key={session.key}
            room={session.room}
            status={status}
            onClose={() => onOpenChange(false)}
            onSaved={onSaved}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function EditRoomBody({
  room,
  status,
  onClose,
  onSaved,
}: {
  room: ExamRoomDetail;
  status: RoomStatus;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [defaultValues] = useState<RoomFormValues>(() => ({
    name: room.name,
    start: toLocalInputValue(new Date(room.startTime)),
    end: toLocalInputValue(new Date(room.endTime)),
    password: room.password ?? '',
    ...settingsToForm(room.settings),
  }));
  const [minEnd] = useState(() =>
    status === 'ongoing' ? toMinute(room.endTime) : null
  );
  const { mutate, isPending, error, reset } = useUpdateRoom(room.id);

  const onSubmit = (values: RoomFormValues, changed: Set<RoomFormField>) => {
    const payload: UpdateRoomPayload = {};
    if (changed.has('name')) payload.name = values.name.trim();
    if (changed.has('start')) {
      payload.startTime = fromLocalInputValue(values.start)?.toISOString();
    }
    if (changed.has('end')) {
      payload.endTime = fromLocalInputValue(values.end)?.toISOString();
    }
    if (changed.has('password')) {
      payload.password = values.password?.trim() || null;
    }
    if (SETTINGS_FIELDS.some((field) => changed.has(field))) {
      payload.settings = settingsFromForm(values, room.settings.maxAttempts);
    }
    if (Object.keys(payload).length === 0) {
      onClose();
      return;
    }
    reset();
    mutate(payload, {
      onSuccess: () => {
        onSaved();
        onClose();
      },
    });
  };

  return (
    <>
      <SheetHeader className="border-ink/10 bg-sheet gap-0 border-b px-5 pt-5 pb-4 text-left md:px-6">
        <div className="flex items-center gap-2 pr-10">
          <RoomStatusBadge status={status} />
          <span className="text-graphite/70 text-xs font-medium tabular-nums">
            Mã phòng {room.roomCode}
          </span>
        </div>
        <SheetTitle className="font-display text-graphite mt-1.5 pr-10 text-xl leading-snug font-bold">
          Sửa phòng thi
        </SheetTitle>
        <SheetDescription className="text-graphite/70 mt-0.5 pr-10 text-sm">
          {INTRO[status]}
        </SheetDescription>
      </SheetHeader>
      <RoomForm
        duration={room.duration}
        defaultValues={defaultValues}
        locks={roomLocks(status)}
        lockReason={LOCK_REASON[status]}
        minEnd={minEnd}
        submitLabel="Lưu thay đổi"
        pendingLabel="Đang lưu…"
        isPending={isPending}
        requireChanges
        errorMessage={
          error
            ? (apiErrorMessage(error) ??
              'Không lưu được thay đổi. Kiểm tra kết nối mạng rồi thử lại.')
            : null
        }
        footerNote={
          status === 'scheduled'
            ? 'Đổi cách trộn hoặc số mã đề thì các mã đề được sinh lại.'
            : undefined
        }
        onSubmit={onSubmit}
        onCancel={onClose}
      />
    </>
  );
}
