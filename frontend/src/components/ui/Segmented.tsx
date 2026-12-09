import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface SegmentedProps extends Omit<
  ComponentProps<typeof RadioGroupPrimitive.Root>,
  'onChange'
> {
  options: { value: string; label: ReactNode; ariaLabel?: string }[];
  onChange: (value: string) => void;
  itemClassName?: string;
}

/** Nhóm nút chọn một (radio) dạng thanh phân đoạn, điều hướng bằng phím mũi tên. */
export function Segmented({
  options,
  value,
  onChange,
  className,
  itemClassName,
  ...props
}: SegmentedProps) {
  return (
    <RadioGroupPrimitive.Root
      value={value}
      onValueChange={onChange}
      className={cn(
        'border-ink/10 bg-sheet grid gap-1 rounded-xl border p-1',
        className
      )}
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
      }}
      {...props}
    >
      {options.map((opt) => (
        <RadioGroupPrimitive.Item
          key={opt.value}
          value={opt.value}
          aria-label={opt.ariaLabel}
          className={cn(
            'text-graphite/70 hover:text-graphite focus-visible:ring-ink/40 data-[state=checked]:text-ink rounded-lg px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 data-[state=checked]:bg-white data-[state=checked]:shadow-sm',
            itemClassName
          )}
        >
          {opt.label}
        </RadioGroupPrimitive.Item>
      ))}
    </RadioGroupPrimitive.Root>
  );
}
