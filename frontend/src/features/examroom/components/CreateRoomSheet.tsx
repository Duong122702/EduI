import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Lock, Share2 } from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/Button';
import { CopyButton } from '@/components/shared/CopyButton';
import { getSubjectPaths } from '@/constants/subjectPaths';
import { useCreateRoom } from '@/hooks/ExamRoom/useCreateRoom';
import type { Exam } from '@/Models/exams.model';
import type { ExamRoomDetail } from '@/Models/examRoom.model';
import { apiErrorMessage } from '@/utils/apiErrorMessage';
import {
  addMinutes,
  formatDateTime,
  fromLocalInputValue,
  nextQuarterHour,
  toLocalInputValue,
} from '@/utils/dateTime';
import {
  settingsFromForm,
  type RoomFormValues,
} from '../schemas/RoomForm.schema';
import { VISIBILITY_TEXT, roomShareText, shuffleText } from '../roomDisplay';
import { RoomForm } from './RoomForm';

interface CreateRoomSheetProps {
  /** Đề (đã chốt) cần tạo phòng; null = đóng. */
  exam: Exam | null;
  onOpenChange: (open: boolean) => void;
}

/** Mặc định phòng mở dư 15 phút so với thời gian làm bài. */
const DEFAULT_EXTRA_WINDOW = 15;

export function CreateRoomSheet({ exam, onOpenChange }: CreateRoomSheetProps) {
  // Giữ đề đang hiện trong lúc tấm đóng lại; mở lại thì làm form mới.
  const [session, setSession] = useState({ exam, key: 0 });
  if (exam && exam !== session.exam) {
    setSession({ exam, key: session.key + 1 });
  }

  return (
    <Sheet open={!!exam} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full gap-0 bg-white p-0 sm:max-w-xl"
      >
        {session.exam && (
          <CreateRoomBody
            key={session.key}
            exam={session.exam}
            onClose={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function CreateRoomBody({
  exam,
  onClose,
}: {
  exam: Exam;
  onClose: () => void;
}) {
  const [created, setCreated] = useState<ExamRoomDetail | null>(null);
  const { icon: SubjectIcon, name: subjectName } = getSubjectPaths(
    exam.subject
  );

  return (
    <>
      <SheetHeader className="border-ink/10 bg-sheet gap-0 border-b px-5 pt-5 pb-4 text-left md:px-6">
        <p className="text-graphite/70 flex items-center gap-1.5 pr-10 text-xs font-medium">
          <SubjectIcon className="text-ink size-4" aria-hidden="true" />
          {subjectName === 'Môn học khác' ? exam.subject : subjectName} ·{' '}
          {exam.duration} phút · {exam.questionCount} câu
        </p>
        <SheetTitle className="font-display text-graphite mt-1 pr-10 text-xl leading-snug font-bold">
          {created ? 'Đã tạo phòng thi' : 'Tạo phòng thi'}
        </SheetTitle>
        <SheetDescription className="text-graphite/70 mt-0.5 pr-10 text-sm">
          Đề: {exam.title}
        </SheetDescription>
      </SheetHeader>
      {created ? (
        <RoomCreated room={created} onClose={onClose} />
      ) : (
        <CreateRoomForm exam={exam} onCreated={setCreated} onCancel={onClose} />
      )}
    </>
  );
}

function CreateRoomForm({
  exam,
  onCreated,
  onCancel,
}: {
  exam: Exam;
  onCreated: (room: ExamRoomDetail) => void;
  onCancel: () => void;
}) {
  const [defaultValues] = useState<RoomFormValues>(() => {
    const start = nextQuarterHour();
    return {
      name: exam.title,
      start: toLocalInputValue(start),
      end: toLocalInputValue(
        addMinutes(start, exam.duration + DEFAULT_EXTRA_WINDOW)
      ),
      password: '',
      numPapers: 4,
      shuffleQuestions: true,
      shuffleOptions: true,
      showScore: 'after_submit',
      showAnswers: 'after_end',
      lateJoinMinutes: null,
      detectTabSwitch: true,
      maxViolations: 3,
      autoSubmitOnExceed: true,
    };
  });
  const { mutate, isPending, error, reset } = useCreateRoom();

  const onSubmit = (values: RoomFormValues) => {
    const startTime = fromLocalInputValue(values.start);
    const endTime = fromLocalInputValue(values.end);
    if (!startTime || !endTime) return;
    reset();
    mutate(
      {
        examId: exam.id,
        name: values.name.trim(),
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        password: values.password?.trim() || null,
        // Làm lại đề = tạo phòng mới, nên mỗi học sinh làm một lượt.
        settings: settingsFromForm(values, 1),
      },
      { onSuccess: (res) => onCreated(res.data.data) }
    );
  };

  return (
    <RoomForm
      duration={exam.duration}
      defaultValues={defaultValues}
      submitLabel="Tạo phòng thi"
      pendingLabel="Đang tạo…"
      isPending={isPending}
      errorMessage={
        error
          ? (apiErrorMessage(error) ??
            'Không tạo được phòng thi. Kiểm tra kết nối mạng rồi thử lại.')
          : null
      }
      footerNote={
        <>
          <Lock className="size-3.5 shrink-0" aria-hidden="true" />
          Tạo phòng xong, câu hỏi của đề sẽ bị khoá.
        </>
      }
      onSubmit={onSubmit}
      onCancel={onCancel}
    />
  );
}

function RoomCreated({
  room,
  onClose,
}: {
  room: ExamRoomDetail;
  onClose: () => void;
}) {
  return (
    <>
      <div className="flex-1 space-y-6 overflow-y-auto px-5 py-6 md:px-6">
        <p className="text-graphite flex items-center gap-2 text-sm">
          <CheckCircle2 className="text-ink size-4 shrink-0" />
          Gửi mã phòng{room.password ? ' và mật khẩu' : ''} cho học sinh để vào
          làm bài.
        </p>

        <div className="bg-sheet border-ink/10 grid gap-4 rounded-2xl border p-5 sm:grid-cols-2">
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
                <p className="text-graphite font-mono text-2xl font-semibold tracking-wider">
                  {room.password}
                </p>
                <CopyButton value={room.password} label="Sao chép mật khẩu" />
              </div>
            ) : (
              <p className="text-graphite/60 mt-2 text-sm">
                Không có, ai có mã phòng đều vào được.
              </p>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-[7rem_1fr] gap-x-4 gap-y-3 text-sm">
          <dt className="text-graphite/65">Tên phòng</dt>
          <dd className="text-graphite font-medium">{room.name}</dd>
          <dt className="text-graphite/65">Mở phòng</dt>
          <dd className="text-graphite tabular-nums">
            {formatDateTime(room.startTime)}
            <br />
            đến {formatDateTime(room.endTime)}
          </dd>
          <dt className="text-graphite/65">Làm bài</dt>
          <dd className="text-graphite">{room.duration} phút</dd>
          <dt className="text-graphite/65">Mã đề</dt>
          <dd>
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
              {shuffleText(room.settings)}
            </p>
          </dd>
          <dt className="text-graphite/65">Kết quả</dt>
          <dd className="text-graphite">
            Điểm: {VISIBILITY_TEXT[room.settings.showScore]}. Đáp án:{' '}
            {VISIBILITY_TEXT[room.settings.showAnswers]}.
          </dd>
        </dl>

        <p className="text-graphite/60 flex items-start gap-2 text-xs leading-relaxed">
          <Lock className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          Câu hỏi của đề “{room.examTitle}” đã bị khoá vì đề đang dùng trong
          phòng thi. Muốn đổi câu hỏi thì tạo đề mới.
        </p>
      </div>

      <div className="border-ink/10 flex flex-wrap items-center justify-end gap-2 border-t px-5 py-4 md:px-6">
        <CopyButton
          value={roomShareText(room)}
          label="Sao chép thông tin gửi học sinh"
          showLabel
          icon={<Share2 />}
        />
        <Button
          type="button"
          variant="outline"
          className="border-ink/20 h-10 px-4"
          onClick={onClose}
        >
          Xong
        </Button>
        <Button asChild className="bg-ink hover:bg-ink/90 h-10 px-4 text-white">
          <Link to={`/dashboard/rooms/${room.id}`} onClick={onClose}>
            Xem phòng thi
            <ArrowRight />
          </Link>
        </Button>
      </div>
    </>
  );
}
