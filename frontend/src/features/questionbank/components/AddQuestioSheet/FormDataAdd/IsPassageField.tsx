import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from '@/components/ui/form';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { Segmented } from '@/components/ui/Segmented';
import { fieldHintClass, fieldLabelClass } from '../formStyles';

interface IsPassageFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
}

const KIND_OPTIONS = [
  { value: 'single', label: 'Câu hỏi' },
  { value: 'passage', label: 'Đoạn văn chung' },
];

export const IsPassageField = <T extends FieldValues>({
  control,
  name,
}: IsPassageFieldProps<T>) => {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="gap-2">
          <FormLabel className={fieldLabelClass}>Loại nội dung</FormLabel>
          <FormControl>
            <Segmented
              options={KIND_OPTIONS}
              value={field.value ? 'passage' : 'single'}
              onChange={(v) => field.onChange(v === 'passage')}
            />
          </FormControl>
          <p className={fieldHintClass}>
            {field.value
              ? 'Đoạn văn hoặc hình dùng chung cho nhiều câu hỏi con. Không có đáp án và không tính điểm.'
              : 'Một câu hỏi có đáp án, được chấm điểm khi nằm trong đề thi.'}
          </p>
        </FormItem>
      )}
    />
  );
};
