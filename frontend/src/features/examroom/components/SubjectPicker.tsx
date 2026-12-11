import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { SUBJECT_LIST } from '@/constants/subjectList';
import { getSubjectPaths } from '@/constants/subjectPaths';
import { cn } from '@/lib/utils';

interface SubjectPickerProps extends Omit<
  ComponentProps<typeof RadioGroupPrimitive.Root>,
  'onChange' | 'value'
> {
  value: string;
  onChange: (value: string) => void;
}

/** Chọn một trong các môn có cấu trúc đề thi (backend chỉ nhận các môn này). */
export function SubjectPicker({
  value,
  onChange,
  className,
  ...props
}: SubjectPickerProps) {
  return (
    <RadioGroupPrimitive.Root
      value={value}
      onValueChange={onChange}
      className={cn('grid grid-cols-2 gap-1.5', className)}
      {...props}
    >
      {SUBJECT_LIST.map((subject) => {
        const config = getSubjectPaths(subject);
        const Icon = config.icon;
        return (
          <RadioGroupPrimitive.Item
            key={subject}
            value={subject}
            className="border-ink/12 text-graphite hover:border-ink/30 focus-visible:ring-ink/40 data-[state=checked]:border-ink data-[state=checked]:bg-ink/5 data-[state=checked]:text-ink flex items-center gap-2 rounded-lg border bg-white px-3 py-2 text-left text-sm transition-colors outline-none focus-visible:ring-2 data-[state=checked]:font-medium"
          >
            <Icon aria-hidden="true" className="size-4 shrink-0" />
            {config.name}
          </RadioGroupPrimitive.Item>
        );
      })}
    </RadioGroupPrimitive.Root>
  );
}
