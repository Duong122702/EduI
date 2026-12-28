import { Button } from '@/components/ui/Button';
import { BankSnapshot } from '@/features/dashboard/components/BankSnapshot';
import { GettingStarted } from '@/features/dashboard/components/GettingStarted';
import { RecentExams } from '@/features/dashboard/components/RecentExams';
import { JoinCodeForm } from '@/features/studentexam/components/JoinCodeForm';
import { useTeacherOverview } from '@/hooks/Dashboard/useTeacherOverview';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { CalendarClock, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';

const vi = (n: number) => n.toLocaleString('vi-VN');

/** Tên tiếng Việt: tên gọi là từ cuối cùng ("Nguyễn Văn An" -> "An"). */
const givenName = (name?: string) => name?.trim().split(/\s+/).pop() ?? '';

const greeting = (hour: number) =>
  hour < 11
    ? 'Chào buổi sáng'
    : hour < 13
      ? 'Chào buổi trưa'
      : hour < 18
        ? 'Chào buổi chiều'
        : 'Chào buổi tối';

function Greeting({ children }: { children?: React.ReactNode }) {
  const name = givenName(useAuthStore((state) => state.user?.name));
  const now = new Date();
  const today = now.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-graphite/60 text-sm first-letter:uppercase">
          {today}
        </p>
        <h1 className="font-display text-graphite mt-1 text-3xl font-bold tracking-tight">
          {greeting(now.getHours())}
          {name && `, ${name}`}
        </h1>
      </div>
      {children}
    </header>
  );
}

interface StatTileProps {
  label: string;
  value: number;
  caption: string;
  isPending: boolean;
  /** Số > 0 là việc cần xử lý: tô màu mực đỏ */
  attention?: boolean;
}

function StatTile({
  label,
  value,
  caption,
  isPending,
  attention,
}: StatTileProps) {
  const flagged = attention && !isPending && value > 0;
  return (
    <div className="border-ink/10 rounded-2xl border bg-white p-4 md:p-5">
      <dt className="text-graphite/70 text-sm font-medium">{label}</dt>
      <dd>
        <span
          className={cn(
            'font-display mt-2 block text-3xl font-bold tabular-nums',
            flagged ? 'text-pen' : 'text-graphite'
          )}
        >
          {isPending ? '–' : vi(value)}
        </span>
        <span className="text-graphite/60 mt-1 block text-xs leading-snug">
          {isPending ? ' ' : caption}
        </span>
      </dd>
    </div>
  );
}

function TeacherOverview() {
  const { exams, bank, subjects } = useTeacherOverview();
  const isNewTeacher = !exams.isPending && !exams.isError && exams.total === 0;
  const offStructure = exams.missingQuestions + exams.extraQuestions;
  const coveredSubjects = subjects.items.filter((s) => s.count > 0).length;
  // Thống kê đề chỉ tính trên các đề đã tải về: nói rõ khi chưa phải toàn bộ
  const scope =
    exams.total > exams.sampled ? ` trong ${exams.sampled} đề mới nhất` : '';

  return (
    <div className="space-y-6 py-2 md:py-4">
      <Greeting>
        <div className="flex flex-wrap gap-2">
          <Button
            asChild
            variant="outline"
            className="border-ink/20 text-ink hover:bg-ink/5 h-10 bg-white px-4"
          >
            <Link to="/dashboard/questions">Thêm câu hỏi</Link>
          </Button>
          <Button
            asChild
            className="bg-ink hover:bg-ink/90 h-10 px-4 text-white"
          >
            <Link to="/dashboard/exams" state={{ createExam: true }}>
              <Plus />
              Tạo đề thi
            </Link>
          </Button>
        </div>
      </Greeting>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="Đề thi"
          value={exams.total}
          caption="đề bạn đã tạo"
          isPending={exams.isPending}
        />
        <StatTile
          label="Đang dùng trong phòng thi"
          value={exams.inRooms}
          caption={
            exams.roomCount > 0
              ? `${vi(exams.roomCount)} mã phòng${scope}`
              : `chưa có đề nào được dùng${scope}`
          }
          isPending={exams.isPending}
        />
        <StatTile
          label="Đề chưa đúng cấu trúc"
          value={offStructure}
          caption={
            exams.total === 0
              ? 'chưa có đề'
              : offStructure === 0
                ? `mọi đề đã đủ câu${scope}`
                : [
                    exams.missingQuestions > 0 &&
                      `${vi(exams.missingQuestions)} thiếu câu`,
                    exams.extraQuestions > 0 &&
                      `${vi(exams.extraQuestions)} thừa câu`,
                  ]
                    .filter(Boolean)
                    .join(', ') + scope
          }
          isPending={exams.isPending}
          attention
        />
        <StatTile
          label="Câu hỏi trong kho"
          value={bank.total}
          caption={`có ở ${coveredSubjects}/${subjects.items.length} môn`}
          isPending={bank.isPending || subjects.isPending}
        />
      </dl>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {isNewTeacher ? (
          <GettingStarted hasQuestions={bank.total > 0} />
        ) : (
          <RecentExams
            exams={exams.recent}
            isPending={exams.isPending}
            isError={exams.isError}
          />
        )}
        <BankSnapshot
          isPending={bank.isPending}
          total={bank.total}
          byLevel={bank.byLevel}
          unleveled={bank.unleveled}
          subjects={subjects.items}
          isSubjectsPending={subjects.isPending}
        />
      </div>
    </div>
  );
}

/** Học sinh: vào phòng bằng mã giáo viên gửi. Lịch thi / kết quả chưa có API. */
function StudentOverview() {
  return (
    <div className="space-y-6 py-2 md:py-4">
      <Greeting />
      <section className="border-ink/10 rounded-2xl border bg-white p-6">
        <div className="flex items-start gap-4">
          <span className="bg-sheet text-ink hidden size-11 shrink-0 items-center justify-center rounded-full sm:flex">
            <CalendarClock aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-graphite font-semibold">Vào phòng thi</h2>
            <p className="text-graphite/70 mt-0.5 text-sm leading-relaxed">
              Nhập mã phòng giáo viên gửi để xem thông tin phòng và bắt đầu làm
              bài.
            </p>
            <JoinCodeForm className="mt-4 max-w-md" size="md" />
          </div>
        </div>
      </section>
    </div>
  );
}

function Overview() {
  const role = useAuthStore((state) => state.role);
  return role === 'teacher' ? <TeacherOverview /> : <StudentOverview />;
}

export default Overview;
