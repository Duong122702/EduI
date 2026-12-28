import {
  DEFAULT_SUBJECT_PATHS,
  getSubjectPaths,
} from '@/constants/subjectPaths';
import { StructureMeter } from '@/features/examroom/components/StructureMeter';
import { roomsOf } from '@/hooks/Dashboard/useTeacherOverview';
import type { Exam } from '@/Models/exams.model';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

interface RecentExamsProps {
  exams: Exam[];
  isPending: boolean;
  isError: boolean;
}

const SKELETON_ROWS = 3;

const formatDate = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
};

/** Năm đề mới nhất; bấm một đề để mở danh sách câu của đề đó. */
export function RecentExams({ exams, isPending, isError }: RecentExamsProps) {
  return (
    <section
      aria-labelledby="recent-exams-heading"
      className="border-ink/10 rounded-2xl border bg-white"
    >
      <div className="border-ink/10 flex items-center justify-between gap-4 border-b px-5 py-4">
        <h2
          id="recent-exams-heading"
          className="font-display text-graphite font-semibold"
        >
          Đề thi gần đây
        </h2>
        <Link
          to="/dashboard/exams"
          className="text-primary-dark hover:text-ink focus-visible:ring-ink/40 flex items-center gap-1 rounded text-sm font-medium outline-none focus-visible:ring-2"
        >
          Xem tất cả
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>

      {isPending ? (
        <ul aria-busy="true" aria-label="Đang tải đề thi">
          {Array.from({ length: SKELETON_ROWS }, (_, i) => (
            <li
              key={i}
              className="border-ink/5 flex animate-pulse items-center gap-4 border-b px-5 py-4 last:border-b-0"
            >
              <div className="bg-ink/8 size-10 rounded-lg" />
              <div className="flex-1 space-y-2">
                <div className="bg-ink/8 h-3 w-1/2 rounded" />
                <div className="bg-ink/8 h-3 w-1/4 rounded" />
              </div>
            </li>
          ))}
        </ul>
      ) : isError ? (
        <p className="text-graphite/70 px-5 py-10 text-center text-sm">
          Không tải được danh sách đề. Tải lại trang để thử lại.
        </p>
      ) : (
        <ul>
          {exams.map((exam) => {
            const subject = getSubjectPaths(exam.subject);
            const SubjectIcon = subject.icon;
            const subjectName =
              subject === DEFAULT_SUBJECT_PATHS ? exam.subject : subject.name;
            const rooms = roomsOf(exam);
            const createdAt = formatDate(exam.createdAt);

            return (
              <li
                key={exam.id}
                className="border-ink/5 border-b last:border-b-0"
              >
                <Link
                  to="/dashboard/exams"
                  state={{ viewExam: exam }}
                  className="hover:bg-sheet/60 focus-visible:ring-ink/40 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-3 px-5 py-4 outline-none focus-visible:ring-2 focus-visible:ring-inset sm:grid-cols-[auto_minmax(0,1fr)_auto]"
                >
                  <span className="bg-sheet text-ink flex size-10 shrink-0 items-center justify-center rounded-lg">
                    <SubjectIcon aria-hidden="true" className="size-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="text-graphite block truncate leading-snug font-semibold">
                      {exam.title}
                    </span>
                    <span className="text-graphite/60 mt-0.5 block text-xs">
                      {subjectName}, {exam.duration} phút
                      {createdAt && `, tạo ngày ${createdAt}`}
                      {rooms.length > 0 && (
                        <>
                          {', phòng '}
                          <span className="text-ink font-semibold tracking-wide tabular-nums">
                            {rooms.join(', ')}
                          </span>
                        </>
                      )}
                    </span>
                  </span>
                  <StructureMeter
                    subject={exam.subject}
                    count={exam.questionCount}
                    className="col-span-2 w-full sm:col-span-1 sm:w-36"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
