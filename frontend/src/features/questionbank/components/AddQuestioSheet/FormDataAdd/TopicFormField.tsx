import { Button } from '@/components/ui/Button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useTopics } from '@/hooks/Question/useTopics';
import { joinTopics, splitTopics } from '@/lib/topics';
import { cn } from '@/lib/utils';
import { Check, ChevronsUpDown, Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { fieldLabelClass } from '../formStyles';

interface TopicFormFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  // Môn đang chọn: chỉ gợi ý chủ đề của môn này (bỏ trống thì gợi ý tất cả).
  subject?: string;
}

// Field lưu chuỗi đã nối (vd "Tích phân - Đạo hàm"); combobox tách ra để chọn nhiều.
export const TopicFormField = <T extends FieldValues>({
  control,
  name,
  subject,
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
              (không bắt buộc, chọn được nhiều)
            </span>
          </FormLabel>
          <TopicCombobox
            value={field.value ?? ''}
            onChange={field.onChange}
            subject={subject?.trim() || undefined}
          />
          <FormMessage />
        </FormItem>
      )}
    />
  );
};

const sameTopic = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function TopicCombobox({
  value,
  onChange,
  subject,
}: {
  value: string;
  onChange: (value: string) => void;
  subject?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const { topics: fetchedTopics, isLoading } = useTopics(subject, open);
  const typed = search.trim().replace(/\s+/g, ' ');

  const selected = useMemo(() => splitTopics(value), [value]);
  const isSelected = (topic: string) =>
    selected.some((t) => sameTopic(t, topic));

  // Chủ đề đã chọn luôn có trong danh sách, kể cả khi chưa được lưu (vừa nhập tay).
  const topics = useMemo(() => {
    const extra = selected.filter(
      (s) => !fetchedTopics.some((t) => sameTopic(t, s))
    );
    return [...extra, ...fetchedTopics];
  }, [fetchedTopics, selected]);

  const typedExists = topics.some((t) => sameTopic(t, typed));
  // Dấu "-" dùng để ngăn cách các chủ đề khi lưu nên không được nằm trong tên chủ đề.
  const typedHasSeparator = typed.includes('-');

  const setTopics = (next: string[]) => onChange(joinTopics(next));

  const toggle = (topic: string) => {
    setTopics(
      isSelected(topic)
        ? selected.filter((t) => !sameTopic(t, topic))
        : [...selected, topic]
    );
  };

  const addTyped = () => {
    if (!typed || typedHasSeparator) return;
    if (!isSelected(typed)) setTopics([...selected, typed]);
    setSearch('');
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setSearch('');
      }}
    >
      <PopoverTrigger asChild>
        <FormControl>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className={cn(
              'border-ink/15 hover:bg-sheet/60 focus-visible:border-ink/40 focus-visible:ring-ink/15 h-auto min-h-10 w-full justify-between rounded-lg bg-white px-3 py-1.5 font-normal',
              selected.length === 0 && 'text-graphite/50'
            )}
          >
            {selected.length > 0 ? (
              <span className="flex min-w-0 flex-wrap gap-1">
                {selected.map((topic) => (
                  <span
                    key={topic}
                    className="bg-sheet text-ink max-w-full truncate rounded-md px-2 py-0.5 text-xs font-medium"
                  >
                    {topic}
                  </span>
                ))}
              </span>
            ) : (
              <span className="truncate">Chọn hoặc nhập chủ đề</span>
            )}
            <ChevronsUpDown className="opacity-50" />
          </Button>
        </FormControl>
      </PopoverTrigger>
      <PopoverContent
        className="w-(--radix-popover-trigger-width) p-0"
        align="start"
      >
        <Command>
          <CommandInput
            placeholder="Tìm hoặc gõ chủ đề mới"
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            {!typed && (
              <CommandEmpty className="text-graphite/60 py-4 text-sm">
                {isLoading
                  ? 'Đang tải chủ đề…'
                  : subject
                    ? `Môn ${subject} chưa có chủ đề nào. Gõ để thêm mới.`
                    : 'Chưa có chủ đề nào. Gõ để thêm mới.'}
              </CommandEmpty>
            )}
            {topics.length > 0 && (
              <CommandGroup
                heading={subject ? `Chủ đề môn ${subject}` : undefined}
              >
                {topics.map((topic) => (
                  <CommandItem
                    key={topic}
                    value={topic}
                    onSelect={() => toggle(topic)}
                  >
                    <Check
                      className={cn(
                        'text-ink size-4',
                        isSelected(topic) ? 'opacity-100' : 'opacity-0'
                      )}
                    />
                    <span className="truncate">{topic}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {typed && !typedExists && (
              <CommandGroup forceMount>
                {typedHasSeparator ? (
                  <p className="text-graphite/60 px-3 py-2 text-sm">
                    Tên chủ đề không được chứa dấu “-” (dấu này dùng để ngăn
                    cách các chủ đề).
                  </p>
                ) : (
                  <CommandItem
                    forceMount
                    value={`__create__${typed}`}
                    onSelect={addTyped}
                    className="text-ink font-medium"
                  >
                    <Plus className="size-4" />
                    <span className="truncate">Thêm chủ đề “{typed}”</span>
                  </CommandItem>
                )}
              </CommandGroup>
            )}
            {selected.length > 0 && !typed && (
              <CommandGroup forceMount>
                <CommandItem
                  forceMount
                  value="__clear__"
                  onSelect={() => setTopics([])}
                  className="text-graphite/70"
                >
                  <X className="size-4" />
                  Bỏ chọn tất cả
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
