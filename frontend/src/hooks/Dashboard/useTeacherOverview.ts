import { getAllExamsApi } from '@/api/exam/getAllExams.api';
import { getAllQuestions } from '@/api/question/getAll.api';
import { SUBJECT_LIST } from '@/constants/subjectList';
import { useLevelDistribution } from '@/hooks/Question/useLevelDistribution';
import type { Exam } from '@/Models/exams.model';
import { examStructureTotal } from '@/utils/examStructure';
import { useQueries, useQuery } from '@tanstack/react-query';

/** Số đề tải về để tính thống kê (backend chưa có API thống kê đề). */
export const OVERVIEW_EXAM_LIMIT = 100;
export const RECENT_EXAM_COUNT = 5;

export const roomsOf = (exam: Exam) =>
  (exam.roomCodes ?? []).filter((code): code is string => Boolean(code));

/** So số câu của đề với cấu trúc đề tốt nghiệp của môn (môn chưa có cấu trúc: chỉ cần có câu). */
const structureGap = (exam: Exam) => {
  const target = examStructureTotal(exam.subject);
  if (!target) return exam.questionCount === 0 ? 'missing' : 'ok';
  if (exam.questionCount < target) return 'missing';
  return exam.questionCount > target ? 'extra' : 'ok';
};

export const useTeacherOverview = () => {
  const examParams = { page: 1, page_size: OVERVIEW_EXAM_LIMIT };
  const examsQuery = useQuery({
    // Cùng dạng key với useExams để dùng chung cache và tự làm mới khi tạo đề
    queryKey: ['exams', examParams],
    queryFn: () => getAllExamsApi(examParams),
    staleTime: 5 * 60 * 1000,
  });

  // Tổng số câu và phân bố theo mức độ của cả kho
  const levels = useLevelDistribution({});

  // Số câu theo từng môn: mỗi môn gọi get_all với page_size = 1 và đọc `total`
  const subjectResults = useQueries({
    queries: SUBJECT_LIST.map((subject) => {
      const query = { subject, page: 1, page_size: 1 };
      return {
        queryKey: ['questions', 'count', query],
        queryFn: () => getAllQuestions(query),
        staleTime: 5 * 60 * 1000,
      };
    }),
  });

  const exams = examsQuery.data?.data.data.exams ?? [];
  const totalExams = examsQuery.data?.data.data.total ?? 0;

  return {
    exams: {
      isPending: examsQuery.isPending,
      isError: examsQuery.isError,
      total: totalExams,
      /** Các số dưới đây chỉ tính trên những đề đã tải về */
      sampled: exams.length,
      recent: exams.slice(0, RECENT_EXAM_COUNT),
      inRooms: exams.filter((e) => roomsOf(e).length > 0).length,
      roomCount: exams.reduce((sum, e) => sum + roomsOf(e).length, 0),
      /** Đề thiếu câu so với cấu trúc */
      missingQuestions: exams.filter((e) => structureGap(e) === 'missing')
        .length,
      /** Đề thừa câu so với cấu trúc */
      extraQuestions: exams.filter((e) => structureGap(e) === 'extra').length,
    },
    bank: {
      isPending: levels.isPending,
      total: levels.total,
      byLevel: levels.byLevel,
      unleveled: levels.unleveled,
    },
    subjects: {
      isPending: subjectResults.some((r) => r.isPending),
      items: SUBJECT_LIST.map((subject, i) => ({
        subject,
        count: subjectResults[i].data?.data.data.total ?? 0,
      })),
    },
  };
};
