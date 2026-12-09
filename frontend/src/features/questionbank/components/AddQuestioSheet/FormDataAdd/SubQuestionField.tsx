import { FormField, FormItem } from '@/components/ui/form';
import type { Question } from '@/Models/questions.model';
import { Plus, X } from 'lucide-react';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { fieldHintClass } from '../formStyles';

interface SubQuestionFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  questions: Question[];
  onAddQuestion?: () => void;
  setSelectedQuestions?: React.Dispatch<
    React.SetStateAction<Question[] | null>
  >;
}

export const SubQuestionField = <T extends FieldValues>({
  control,
  name,
  questions,
  onAddQuestion,
  setSelectedQuestions,
}: SubQuestionFieldProps<T>) => {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => {
        const ids: string[] = field.value || [];
        return (
          <FormItem className="gap-3">
            <p className={fieldHintClass}>
              Chọn các câu đã có trong kho để gắn vào đoạn văn này. Chỉ hiện câu
              cùng môn và cùng dạng đã chọn ở trên.
            </p>
            {ids.length > 0 && (
              <ol className="space-y-2">
                {ids.map((id, index) => {
                  const questionData = questions.find((q) => q.id === id);
                  return (
                    <li
                      key={id}
                      className="border-ink/10 flex items-center gap-3 rounded-lg border bg-white py-2 pr-2 pl-3 text-sm"
                    >
                      <span className="text-graphite/60 w-5 shrink-0 tabular-nums">
                        {index + 1}.
                      </span>
                      <span className="text-graphite min-w-0 flex-1 truncate">
                        {questionData?.content || 'Đang tải nội dung câu hỏi…'}
                      </span>
                      <button
                        type="button"
                        aria-label={`Bỏ câu ${index + 1} khỏi đoạn văn`}
                        onClick={() => {
                          field.onChange(ids.filter((val) => val !== id));
                          setSelectedQuestions?.((prev) =>
                            prev ? prev.filter((q) => q.id !== id) : null
                          );
                        }}
                        className="text-graphite/50 hover:text-pen hover:bg-pen/5 focus-visible:ring-ink/40 shrink-0 rounded-md p-1.5 outline-none focus-visible:ring-2"
                      >
                        <X className="size-4" />
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
            <button
              type="button"
              onClick={onAddQuestion}
              className="border-ink/25 text-ink hover:bg-ink/5 focus-visible:ring-ink/40 flex items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2"
            >
              <Plus className="size-4" />
              Chọn câu hỏi con
            </button>
          </FormItem>
        );
      }}
    />
  );
};
