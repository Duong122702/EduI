import { Button } from '@/components/ui/Button';
import { AddExam } from '@/features/examroom/components/AddExam';
import { ExamRoomTable } from '@/features/examroom/components/ExamRoomTable';
import { ExamQuestionsSheet } from '@/features/examroom/components/ExamQuestionsSheet';
import { CreateRoomSheet } from '@/features/examroom/components/CreateRoomSheet';
import { useExams } from '@/hooks/Exam/useExam';
import { useUpdateExamStatus } from '@/hooks/Exam/useUpdateExamStatus';
import { apiErrorMessage } from '@/utils/apiErrorMessage';
import type { Exam } from '@/Models/exams.model';
import type { ExamParamPayload } from '@/schemas/payload/examParamPayload.type';
import { AlertCircle, CheckCircle2, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/** Trang tổng quan gửi kèm khi điều hướng tới đây */
interface ExamRoomLocationState {
  createExam?: boolean;
  viewExam?: Exam;
}

export const ExamRoom = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const intent = location.state as ExamRoomLocationState | null;
  const [isAddExamOpen, setIsAddExamOpen] = useState(
    intent?.createExam === true
  );
  const [viewingExam, setViewingExam] = useState<Exam | null>(
    intent?.viewExam ?? null
  );

  // Dùng state điều hướng một lần rồi xoá, để tải lại trang không mở lại form
  useEffect(() => {
    if (intent) navigate(location.pathname, { replace: true, state: null });
  }, [intent, location.pathname, navigate]);
  const [searchQuery, setSearchQuery] = useState('');
  const [params, setParams] = useState<ExamParamPayload>({
    page: 1,
    page_size: 10,
    title: '',
  });

  // Debounce tìm kiếm theo tên đề (backend lọc theo `title`).
  useEffect(() => {
    const timer = setTimeout(() => {
      setParams((prev) => ({ ...prev, title: searchQuery, page: 1 }));
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const { data, isPending } = useExams(params);

  const [roomExam, setRoomExam] = useState<Exam | null>(null);
  const [notice, setNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const {
    mutate: updateStatus,
    isPending: isPublishing,
    variables: publishing,
  } = useUpdateExamStatus();

  useEffect(() => {
    if (notice?.kind !== 'success') return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const publish = (exam: Exam) => {
    setNotice(null);
    updateStatus(
      { examId: exam.id, status: 'published' },
      {
        onSuccess: () =>
          setNotice({
            kind: 'success',
            text: `Đã chốt đề “${exam.title}”. Giờ bạn có thể tạo phòng thi cho đề này.`,
          }),
        onError: (error) =>
          setNotice({
            kind: 'error',
            text: `Chưa chốt được đề “${exam.title}”: ${
              apiErrorMessage(error) ?? 'kiểm tra kết nối mạng rồi thử lại.'
            }`,
          }),
      }
    );
  };

  return (
    <>
      <div className={isAddExamOpen ? 'hidden' : 'space-y-6 py-2 md:py-4'}>
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <h1 className="font-display text-graphite text-3xl font-bold tracking-tight">
              Đề thi
            </h1>
            <p className="text-graphite/70 mt-1.5 text-sm leading-relaxed">
              Ráp đề từ ngân hàng câu hỏi hoặc từ tệp PDF, chốt đề rồi tạo phòng
              thi. Bấm vào mã phòng bên cạnh đề để xem phòng đó.
            </p>
          </div>
          <Button
            className="bg-ink hover:bg-ink/90 h-10 px-4 text-white"
            onClick={() => setIsAddExamOpen(true)}
          >
            <Plus />
            Tạo đề thi
          </Button>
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

        <ExamRoomTable
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          params={params}
          setParams={setParams}
          exams={data?.exams ?? []}
          totalExams={data?.total ?? 0}
          isPending={isPending}
          onCreate={() => setIsAddExamOpen(true)}
          onViewQuestions={setViewingExam}
          onPublish={publish}
          publishingId={isPublishing ? (publishing?.examId ?? null) : null}
          onCreateRoom={setRoomExam}
        />
      </div>
      <AddExam isOpen={isAddExamOpen} setIsOpen={setIsAddExamOpen} />
      <ExamQuestionsSheet
        exam={viewingExam}
        onOpenChange={(open) => !open && setViewingExam(null)}
      />
      <CreateRoomSheet
        exam={roomExam}
        onOpenChange={(open) => !open && setRoomExam(null)}
      />
    </>
  );
};
