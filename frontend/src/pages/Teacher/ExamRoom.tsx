import { Button } from '@/components/ui/Button';
import { AddExam } from '@/features/examroom/components/AddExam';
import { ExamRoomTable } from '@/features/examroom/components/ExamRoomTable';
import { ExamQuestionsSheet } from '@/features/examroom/components/ExamQuestionsSheet';
import { useExams } from '@/hooks/Exam/useExam';
import type { Exam } from '@/Models/exams.model';
import type { ExamParamPayload } from '@/schemas/payload/examParamPayload.type';
import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';

export const ExamRoom = () => {
  const [isAddExamOpen, setIsAddExamOpen] = useState(false);
  const [viewingExam, setViewingExam] = useState<Exam | null>(null);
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

  return (
    <>
      <div className={isAddExamOpen ? 'hidden' : 'space-y-6 py-2 md:py-4'}>
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <h1 className="font-display text-graphite text-3xl font-bold tracking-tight">
              Đề thi &amp; phòng thi
            </h1>
            <p className="text-graphite/70 mt-1.5 text-sm leading-relaxed">
              Ráp đề từ ngân hàng câu hỏi hoặc từ tệp PDF. Đề đang dùng trong
              phòng thi sẽ hiện mã phòng bên cạnh.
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
        />
      </div>
      <AddExam isOpen={isAddExamOpen} setIsOpen={setIsAddExamOpen} />
      <ExamQuestionsSheet
        exam={viewingExam}
        onOpenChange={(open) => !open && setViewingExam(null)}
      />
    </>
  );
};
