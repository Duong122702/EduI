import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { fieldLabelClass } from '../formStyles';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';

interface ExplanationFormFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
}

export const ExplanationFormField = <T extends FieldValues>({
  control,
  name,
}: ExplanationFormFieldProps<T>) => {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="gap-2">
          <FormLabel className={fieldLabelClass}>
            Lời giải{' '}
            <span className="text-graphite/50 font-normal">
              (không bắt buộc)
            </span>
          </FormLabel>
          <FormControl>
            <Textarea
              placeholder="Các bước giải để học sinh xem sau khi nộp bài"
              value={field.value || ''}
              onChange={field.onChange}
              className="border-ink/15 focus-visible:border-ink/40 focus-visible:ring-ink/15 min-h-24 rounded-lg bg-white text-sm"
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
