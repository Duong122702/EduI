import { Button } from '@/components/ui/Button';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { MathInput } from '@/components/ui/MathInput';
import { cn } from '@/lib/utils';
import { ImagePlus, X } from 'lucide-react';
import type { ChangeEvent, RefObject } from 'react';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { fieldHintClass, fieldLabelClass } from '../formStyles';

interface ContentFormFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  isPassage?: boolean;
  handleFileContentChange: (
    e: ChangeEvent<HTMLInputElement, HTMLInputElement>
  ) => void;
  questionImageRef: RefObject<HTMLInputElement | null>;
  questionImagePreview: string | null;
  handleDelete: () => void;
  questionImageFile: File | null | undefined;
}

export const ContentFormField = <T extends FieldValues>({
  control,
  name,
  isPassage = false,
  handleFileContentChange,
  questionImagePreview,
  questionImageRef,
  handleDelete,
  questionImageFile,
}: ContentFormFieldProps<T>) => {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="gap-2">
          <div className="flex items-center justify-between gap-3">
            <FormLabel className={fieldLabelClass}>
              {isPassage ? 'Đoạn văn' : 'Đề bài'}
            </FormLabel>

            <input
              type="file"
              accept="image/png, image/jpeg, image/jpg, image/webp"
              ref={questionImageRef}
              className="hidden"
              tabIndex={-1}
              aria-hidden="true"
              onChange={handleFileContentChange}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => questionImageRef.current?.click()}
              className={cn(
                'text-graphite/70 hover:text-ink -mr-2 h-8',
                questionImageFile && 'text-ink'
              )}
            >
              <ImagePlus />
              {questionImageFile ? 'Đổi ảnh' : 'Thêm ảnh'}
            </Button>
          </div>

          <FormControl>
            <div className="[&>div]:border-ink/15 [&>div]:focus-within:border-ink/40 [&>div]:focus-within:ring-ink/15 [&>div]:min-h-28 [&>div]:rounded-lg [&>div]:bg-white [&>div]:focus-within:ring-[3px] [&>div]:focus-within:ring-offset-0">
              <MathInput value={field.value} onChange={field.onChange} />
            </div>
          </FormControl>
          <p className={fieldHintClass}>
            Gõ công thức trực tiếp, hoặc mở bàn phím toán ở góc ô nhập.
          </p>

          {questionImagePreview && (
            <div className="border-ink/10 bg-sheet/60 flex items-start gap-3 rounded-xl border p-2.5">
              <div className="border-ink/10 relative inline-block overflow-hidden rounded-lg border bg-white">
                <img
                  src={questionImagePreview}
                  alt={isPassage ? 'Ảnh của đoạn văn' : 'Ảnh đề bài'}
                  className="h-28 max-w-sm rounded object-contain"
                />
                <button
                  type="button"
                  aria-label="Bỏ ảnh"
                  className="absolute top-1 right-1 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"
                  onClick={handleDelete}
                >
                  <X className="size-3.5" />
                </button>
              </div>
              <div className="text-graphite/60 space-y-1 text-xs">
                <p className="text-graphite max-w-xs truncate font-medium">
                  {questionImageFile?.name}
                </p>
                <p>{((questionImageFile?.size || 0) / 1024).toFixed(1)} KB</p>
              </div>
            </div>
          )}

          <FormMessage />
        </FormItem>
      )}
    />
  );
};
