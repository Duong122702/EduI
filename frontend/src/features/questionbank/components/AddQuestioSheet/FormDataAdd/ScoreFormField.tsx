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

interface ScoreFormFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
}

export const ScoreFormField = <T extends FieldValues>({
  control,
  name,
}: ScoreFormFieldProps<T>) => {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="gap-2">
          <FormLabel className={fieldLabelClass}>Điểm</FormLabel>
          <FormControl>
            <Input
              type="number"
              step="0.05"
              placeholder="0.25"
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
