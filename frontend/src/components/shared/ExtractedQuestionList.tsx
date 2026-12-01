import { useMemo } from 'react';
import type { ExtractedQuestion } from '@/api/exam/extractExamPdf.api';
import { EditableQuestionCard } from '@/components/ui/EditableQuestionCard';

interface ExtractedQuestionListProps {
  questions: ExtractedQuestion[];
  onChange: (next: ExtractedQuestion[]) => void;
}

type Row =
  | { kind: 'section'; key: string; title: string; count: number }
  | {
      kind: 'card';
      key: string;
      question: ExtractedQuestion;
      label: string;
      isChild: boolean;
      childCount?: number;
    };

/** Lấy "Câu N" từ sourceLabel (VD "Đề Hóa - Câu 3") để khớp số câu trong đề gốc. */
const labelFromSource = (q: ExtractedQuestion, fallback: number) => {
  const match = q.sourceLabel?.match(/Câu\s*\d+/i);
  return match ? match[0].replace(/\s+/, ' ') : `Câu ${fallback}`;
};

function buildRows(questions: ExtractedQuestion[]): Row[] {
  const passageIds = new Set(
    questions.filter((q) => q.isPassage && q.tempId).map((q) => q.tempId)
  );

  // 1. Gom nhóm: đoạn văn chung + các câu con; câu độc lập đứng riêng.
  const groups: { head: ExtractedQuestion; children: ExtractedQuestion[] }[] = [];
  for (const q of questions) {
    if (q.isPassage) {
      groups.push({
        head: q,
        children: questions.filter((c) => !c.isPassage && c.tempParentId === q.tempId),
      });
    } else if (!q.tempParentId || !passageIds.has(q.tempParentId)) {
      groups.push({ head: q, children: [] });
    }
  }

  const typeOf = (g: (typeof groups)[number]) =>
    g.head.isPassage ? (g.children[0]?.questionType ?? g.head.questionType) : g.head.questionType;
  const sizeOf = (g: (typeof groups)[number]) => (g.head.isPassage ? g.children.length : 1);

  // 2. Trải phẳng thành các dòng hiển thị, chèn tiêu đề khi sang phần mới.
  const rows: Row[] = [];
  let counter = 0;
  let lastType: string | null = null;
  groups.forEach((g, gi) => {
    const type = typeOf(g);
    if (type !== lastType) {
      const count = groups.filter((x) => typeOf(x) === type).reduce((n, x) => n + sizeOf(x), 0);
      rows.push({ kind: 'section', key: `section-${gi}`, title: type, count });
      lastType = type;
    }
    if (g.head.isPassage) {
      rows.push({
        kind: 'card',
        key: g.head.tempId ?? `p-${gi}`,
        question: g.head,
        label: 'Đoạn văn chung',
        isChild: false,
        childCount: g.children.length,
      });
      g.children.forEach((c, ci) => {
        counter += 1;
        rows.push({
          kind: 'card',
          key: c.tempId ?? `c-${gi}-${ci}`,
          question: c,
          label: labelFromSource(c, counter),
          isChild: true,
        });
      });
    } else {
      counter += 1;
      rows.push({
        kind: 'card',
        key: g.head.tempId ?? `q-${gi}`,
        question: g.head,
        label: labelFromSource(g.head, counter),
        isChild: false,
      });
    }
  });
  return rows;
}

/**
 * Danh sách câu hỏi trích xuất từ PDF:
 * - Đoạn văn chung hiển thị trước, các câu con thụt vào bên dưới.
 * - Mỗi khi sang loại câu khác (Phần I/II/III) hiện tiêu đề phần.
 * - Sửa câu nào thì thay đúng object đó (không phụ thuộc vị trí hiển thị).
 */
export function ExtractedQuestionList({ questions, onChange }: ExtractedQuestionListProps) {
  const rows = useMemo(() => buildRows(questions), [questions]);

  const replace = (original: ExtractedQuestion, updated: ExtractedQuestion) =>
    onChange(questions.map((q) => (q === original ? updated : q)));

  return (
    <div className="space-y-3">
      {rows.map((row) =>
        row.kind === 'section' ? (
          <div
            key={row.key}
            className="rounded-md bg-slate-100 px-3 py-1.5 text-xs font-bold tracking-wide text-slate-600 uppercase"
          >
            {row.title} · {row.count} câu
          </div>
        ) : (
          <EditableQuestionCard
            key={row.key}
            question={row.question}
            label={row.label}
            isChild={row.isChild}
            childCount={row.childCount}
            onSave={(u) => replace(row.question, u)}
          />
        )
      )}
    </div>
  );
}
