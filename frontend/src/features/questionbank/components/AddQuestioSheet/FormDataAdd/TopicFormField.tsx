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

interface TopicFormFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
}

export const TopicFormField = <T extends FieldValues>({
  control,
  name,
}: TopicFormFieldProps<T>) => {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="gap-2">
          <FormLabel className={fieldLabelClass}>
            Chủ đề{' '}
            <span className="text-graphite/50 font-normal">
              (không bắt buộc)
            </span>
          </FormLabel>
          <FormControl>
            <Input
              placeholder="Ví dụ: Tích phân, Dao động cơ"
              className={fieldInputClass}
              {...field}
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
