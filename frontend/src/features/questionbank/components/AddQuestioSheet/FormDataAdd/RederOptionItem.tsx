import { Input } from '@/components/ui/Input';
import type { OptionKey } from '../FormDataAdd';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { ImagePlus, X } from 'lucide-react';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import {
  STATEMENT_LABEL,
  parseTrueFalseAnswer,
  serializeTrueFalseAnswer,
} from '@/utils/questionAnswer';
import type { UseFormReturn } from 'react-hook-form';
import type { QuestionFormAddValue } from '@/features/questionbank/Schemas/AddFormSchema';
import { useHandleFile } from '@/hooks/Question/useHandleFile';
import { useObjectUrl } from '@/hooks/useObjectUrl';
import { Segmented } from '@/components/ui/Segmented';

interface RederOptionItemProps {
  optionKey: OptionKey;
  isTrueFalse: boolean;
  /** Trắc nghiệm: phương án này đang được chọn là đáp án đúng. */
  isCorrect?: boolean;
  form: UseFormReturn<QuestionFormAddValue>;
}

const TRUE_FALSE_OPTIONS = [
  { value: 'TRUE', label: 'Đúng' },
  { value: 'FALSE', label: 'Sai' },
];

/**
 * Một phương án (trắc nghiệm) hoặc một ý (Đúng/Sai).
 * Trắc nghiệm: ô chữ cái bên trái là nút chọn đáp án đúng, tô kín khi được chọn
 * như trên phiếu trả lời. Phải được đặt trong RadioGroup của đáp án đúng.
 */
export const RenderOptionItem = ({
  optionKey,
  isTrueFalse,
  isCorrect = false,
  form,
}: RederOptionItemProps) => {
  const selectedFile = form.watch(`options.${optionKey}.image_file`) as
    | File
    | null
    | undefined;
  const previewUrl = useObjectUrl(selectedFile);
  const contentValue = form.watch(`options.${optionKey}.content`) || '';
  const tfValue = parseTrueFalseAnswer(form.watch('correct_answer'))[optionKey];

  const { handleFileChange, handleRemoveImage, fileInputRefs } =
    useHandleFile(form);

  const label = isTrueFalse ? `${STATEMENT_LABEL[optionKey]})` : optionKey;
  // Viết thường phần chữ, giữ nguyên chữ cái phương án (A, B, C, D).
  const name = isTrueFalse
    ? `ý ${STATEMENT_LABEL[optionKey]}`
    : `phương án ${optionKey}`;
  const Name = name.charAt(0).toUpperCase() + name.slice(1);

  return (
    <div
      className={cn(
        'rounded-xl border p-2 transition-colors',
        isCorrect ? 'border-ink/40 bg-ink/5' : 'border-ink/10 bg-white'
      )}
    >
      <div className="flex items-center gap-2">
        {isTrueFalse ? (
          <span
            aria-hidden="true"
            className="text-graphite flex size-9 shrink-0 items-center justify-center text-sm font-semibold"
          >
            {label}
          </span>
        ) : (
          <RadioGroupPrimitive.Item
            value={optionKey}
            aria-label={`${Name} là đáp án đúng`}
            title="Chọn làm đáp án đúng"
            className="border-ink/30 text-ink hover:border-ink/60 focus-visible:ring-ink/40 data-[state=checked]:border-ink data-[state=checked]:bg-ink flex size-9 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-offset-2 data-[state=checked]:text-white"
          >
            {label}
          </RadioGroupPrimitive.Item>
        )}

        <Input
          aria-label={`Nội dung ${name}`}
          placeholder={`Nội dung ${name}`}
          value={contentValue}
          onChange={(e) =>
            form.setValue(`options.${optionKey}.content`, e.target.value, {
              shouldValidate: true,
              shouldDirty: true,
            })
          }
          className="focus-visible:border-ink/40 focus-visible:ring-ink/15 h-9 min-w-0 flex-1 rounded-lg border-transparent bg-transparent text-sm shadow-none hover:bg-white/70 focus-visible:bg-white"
        />

        <input
          type="file"
          accept="image/png, image/jpeg, image/jpg, image/webp"
          ref={fileInputRefs[optionKey]}
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const file = e.target.files?.[0] || null;
            handleFileChange(optionKey, file);
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`${selectedFile ? 'Đổi' : 'Thêm'} ảnh cho ${name}`}
          title={selectedFile ? 'Đổi ảnh' : 'Thêm ảnh'}
          className={cn(
            'text-graphite/50 hover:text-ink shrink-0',
            selectedFile && 'text-ink bg-ink/10'
          )}
          onClick={() => fileInputRefs[optionKey].current?.click()}
        >
          <ImagePlus />
        </Button>

        {isTrueFalse && (
          <Segmented
            aria-label={`${Name}: Đúng hay Sai`}
            options={TRUE_FALSE_OPTIONS}
            value={tfValue === undefined ? '' : tfValue ? 'TRUE' : 'FALSE'}
            onChange={(value) => {
              const next = parseTrueFalseAnswer(
                form.getValues('correct_answer')
              );
              next[optionKey] = value === 'TRUE';
              form.setValue('correct_answer', serializeTrueFalseAnswer(next), {
                shouldValidate: true,
                shouldDirty: true,
              });
            }}
            className="w-32 shrink-0 rounded-lg p-0.5"
            itemClassName="rounded-md px-2 py-1 data-[state=checked]:bg-ink data-[state=checked]:text-white"
          />
        )}
      </div>

      {previewUrl && selectedFile && (
        <div className="mt-2 ml-11 flex items-center gap-3">
          <div className="border-ink/10 relative inline-block overflow-hidden rounded-lg border bg-white p-1">
            <img
              src={previewUrl}
              alt={`Ảnh của ${name}`}
              className="h-20 max-w-xs rounded object-contain"
            />
            <button
              type="button"
              aria-label={`Bỏ ảnh của ${name}`}
              className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"
              onClick={() => handleRemoveImage(optionKey)}
            >
              <X className="size-3.5" />
            </button>
          </div>
          <span className="text-graphite/60 max-w-xs truncate text-xs">
            {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
          </span>
        </div>
      )}
    </div>
  );
};
