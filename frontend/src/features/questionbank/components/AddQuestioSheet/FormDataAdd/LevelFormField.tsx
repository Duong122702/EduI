import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { LEVEL_SCALE, QUESTION_LEVELS } from '@/constants/levelScale';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { Segmented } from '@/components/ui/Segmented';
import { fieldLabelClass } from '../formStyles';

interface LevelFormFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
}

// Mỗi mức hiển thị kèm 4 ô tô, giống cột "Mức độ" trong danh sách câu hỏi.
const LEVEL_OPTIONS = QUESTION_LEVELS.map((level, index) => ({
  value: level,
  label: (
    <span className="flex flex-col items-center gap-1.5">
      <span aria-hidden="true" className="flex gap-0.5">
        {QUESTION_LEVELS.map((_, i) => (
          <span
            key={i}
            className="size-2 rounded-full border"
            style={
              i <= index
                ? {
                    backgroundColor: LEVEL_SCALE[level].fill,
                    borderColor: LEVEL_SCALE[level].fill,
                  }
                : { borderColor: '#b9c6c4' }
            }
          />
        ))}
      </span>
      <span className="whitespace-nowrap">{level}</span>
    </span>
  ),
}));

export const LevelFormField = <T extends FieldValues>({
  control,
  name,
}: LevelFormFieldProps<T>) => {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="gap-2">
          <FormLabel className={fieldLabelClass}>Mức độ</FormLabel>
          <FormControl>
            <Segmented
              options={LEVEL_OPTIONS}
              value={field.value}
              onChange={field.onChange}
              className="max-sm:grid-cols-2!"
              itemClassName="py-2.5"
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
};
