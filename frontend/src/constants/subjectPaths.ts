import {
  Atom,
  BookOpen,
  Calculator,
  Dna,
  FlaskConical,
  Globe,
  HelpCircle,
  Landmark,
  Languages,
  type LucideIcon,
} from 'lucide-react';

interface SubjectPaths {
  icon: LucideIcon;
  name: string;
  badgeStyle: string;
  iconColor: string;
}

export const SUBJECT_PATHS: Record<string, SubjectPaths> = {
  'Toán học': {
    icon: Calculator,
    name: 'Toán học',
    badgeStyle:
      'border-emerald-200/60 bg-emerald-50 text-emerald-600 hover:bg-emerald-50',
    iconColor: 'text-emerald-600',
  },
  'Vật lý': {
    icon: Atom,
    name: 'Vật lý',
    badgeStyle:
      'border-purple-200/60 bg-purple-50 text-purple-600 hover:bg-purple-50',
    iconColor: 'text-purple-600',
  },
  'Hóa học': {
    icon: FlaskConical,
    name: 'Hóa học',
    badgeStyle: 'border-blue-200/60 bg-blue-50 text-blue-600 hover:bg-blue-50',
    iconColor: 'text-blue-600',
  },
  'Ngữ Văn': {
    icon: BookOpen,
    name: 'Ngữ văn',
    badgeStyle:
      'border-amber-200/60 bg-amber-50 text-amber-600 hover:bg-amber-50',
    iconColor: 'text-amber-600',
  },
  'Địa lý': {
    icon: Globe,
    name: 'Địa lý',
    badgeStyle: 'border-cyan-200/60 bg-cyan-50 text-cyan-600 hover:bg-cyan-50',
    iconColor: 'text-cyan-600',
  },
  'Sinh học': {
    icon: Dna,
    name: 'Sinh học',
    badgeStyle: 'border-lime-200/60 bg-lime-50 text-lime-700 hover:bg-lime-50',
    iconColor: 'text-lime-700',
  },
  'Lịch sử': {
    icon: Landmark,
    name: 'Lịch sử',
    badgeStyle: 'border-rose-200/60 bg-rose-50 text-rose-600 hover:bg-rose-50',
    iconColor: 'text-rose-600',
  },
  'Tiếng anh': {
    icon: Languages,
    name: 'Tiếng Anh',
    badgeStyle:
      'border-indigo-200/60 bg-indigo-50 text-indigo-600 hover:bg-indigo-50',
    iconColor: 'text-indigo-600',
  },
};

export const DEFAULT_SUBJECT_PATHS: SubjectPaths = {
  icon: HelpCircle,
  name: 'Môn học khác',
  badgeStyle: 'border-gray-200/60 bg-gray-50 text-gray-600 hover:bg-gray-50',
  iconColor: 'text-gray-600',
};

/** Tra cấu hình môn học, không phân biệt hoa thường. */
export const getSubjectPaths = (subject: string | null | undefined) => {
  const key = Object.keys(SUBJECT_PATHS).find(
    (k) => k.toLowerCase() === subject?.toLowerCase()
  );
  return key ? SUBJECT_PATHS[key] : DEFAULT_SUBJECT_PATHS;
};
