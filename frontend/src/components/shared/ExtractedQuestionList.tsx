import { useId, useMemo } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { isAnswerMissing } from '@/utils/questionAnswer';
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
  const groups: { head: ExtractedQuestion; children: ExtractedQuestion[] }[] =
    [];
  for (const q of questions) {
    if (q.isPassage) {
      groups.push({
        head: q,
        children: questions.filter(
          (c) => !c.isPassage && c.tempParentId === q.tempId
        ),
      });
    } else if (!q.tempParentId || !passageIds.has(q.tempParentId)) {
      groups.push({ head: q, children: [] });
    }
  }

  const typeOf = (g: (typeof groups)[number]) =>
    g.head.isPassage
      ? (g.children[0]?.questionType ?? g.head.questionType)
      : g.head.questionType;
  const sizeOf = (g: (typeof groups)[number]) =>
    g.head.isPassage ? g.children.length : 1;

  // 2. Trải phẳng thành các dòng hiển thị, chèn tiêu đề khi sang phần mới.
  const rows: Row[] = [];
  let counter = 0;
  let lastType: string | null = null;
  groups.forEach((g, gi) => {
    const type = typeOf(g);
    if (type !== lastType) {
      const count = groups
        .filter((x) => typeOf(x) === type)
        .reduce((n, x) => n + sizeOf(x), 0);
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
 * - Đầu danh sách tóm tắt các câu chưa có đáp án, bấm để tới thẳng câu đó.
 * - Đoạn văn chung hiển thị trước, các câu con thụt vào bên dưới.
 * - Mỗi khi sang loại câu khác (Phần I/II/III) hiện tiêu đề phần.
 * - Sửa câu nào thì thay đúng object đó (không phụ thuộc vị trí hiển thị).
 */
export function ExtractedQuestionList({
  questions,
  onChange,
}: ExtractedQuestionListProps) {
  const rows = useMemo(() => buildRows(questions), [questions]);
  const listId = useId();
  const anchorOf = (key: string) => `${listId}-${key}`;

  const replace = (original: ExtractedQuestion, updated: ExtractedQuestion) =>
    onChange(questions.map((q) => (q === original ? updated : q)));

  const cards = rows.filter(
    (r): r is Extract<Row, { kind: 'card' }> => r.kind === 'card'
  );
  const questionCount = cards.filter((r) => !r.question.isPassage).length;
  const missing = cards.filter((r) => isAnswerMissing(r.question));

  const jumpTo = (key: string) => {
    const el = document.getElementById(anchorOf(key));
    if (!el) return;
    const reduce = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    el.scrollIntoView({
      behavior: reduce ? 'auto' : 'smooth',
      block: 'center',
    });
    el.focus({ preventScroll: true });
  };

  return (
    <div className="space-y-3">
      {missing.length === 0 ? (
        <p className="border-ink/15 bg-ink/5 text-graphite flex items-center gap-2 rounded-xl border px-4 py-3 text-sm">
          <CheckCircle2
            aria-hidden="true"
            className="text-ink size-4 shrink-0"
          />
          Cả {questionCount} câu đều đã có đáp án. Xem lại nội dung rồi lưu.
        </p>
      ) : (
        <div className="border-pen/25 bg-pen/5 rounded-xl border px-4 py-3">
          <p className="text-graphite flex items-center gap-2 text-sm">
            <AlertCircle
              aria-hidden="true"
              className="text-pen size-4 shrink-0"
            />
            {missing.length} trong {questionCount} câu chưa có đáp án. Bấm vào
            từng câu để tới và bổ sung.
          </p>
          <ul className="mt-2 flex flex-wrap gap-1.5 pl-6">
            {missing.map((r) => (
              <li key={r.key}>
                <button
                  type="button"
                  onClick={() => jumpTo(r.key)}
                  className="border-pen/30 text-pen hover:bg-pen/10 focus-visible:ring-pen/30 rounded-md border bg-white px-2 py-0.5 text-xs font-medium outline-none focus-visible:ring-2"
                >
                  {r.label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {rows.map((row, i) =>
        row.kind === 'section' ? (
          <h3
            key={row.key}
            className={cn(
              'border-ink/10 flex items-baseline gap-2 border-b pb-1.5',
              i > 0 && 'pt-3'
            )}
          >
            <span className="font-display text-graphite text-base font-semibold">
              {row.title}
            </span>
            <span className="text-graphite/60 text-sm">{row.count} câu</span>
          </h3>
        ) : (
          <EditableQuestionCard
            key={row.key}
            anchorId={anchorOf(row.key)}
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
