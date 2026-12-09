import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/Input';
import { fieldInputClass, fieldLabelClass } from '../formStyles';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';

interface SourceFormFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
}

export const SourceFormField = <T extends FieldValues>({
  control,
  name,
}: SourceFormFieldProps<T>) => {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="gap-2">
          <FormLabel className={fieldLabelClass}>
            Nguồn câu hỏi{' '}
            <span className="text-graphite/50 font-normal">
              (không bắt buộc)
            </span>
          </FormLabel>
          <FormControl>
            <Input
              type="text"
              className={fieldInputClass}
              placeholder="Ví dụ: Đề thi thử THPT 2025, câu 12"
              {...field}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
