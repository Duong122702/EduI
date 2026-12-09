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
import { SUBJECTS_IN_EXAM } from '@/constants/examConfig';
import { cn } from '@/lib/utils';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { fieldLabelClass } from '../formStyles';

interface SubjectFormFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  uniqueSubjects: string[];
}

export const SubjectFormField = <T extends FieldValues>({
  control,
  name,
  uniqueSubjects,
}: SubjectFormFieldProps<T>) => {
  // Môn chuẩn của hệ thống, cộng thêm môn đã có trong kho.
  const subjects = useMemo(
    () =>
      Array.from(
        new Set([...Object.values(SUBJECTS_IN_EXAM), ...uniqueSubjects])
      ),
    [uniqueSubjects]
  );

  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="gap-2">
          <FormLabel className={fieldLabelClass}>Môn học</FormLabel>
          <SubjectCombobox
            value={field.value}
            onChange={field.onChange}
            subjects={subjects}
          />
          <FormMessage />
        </FormItem>
      )}
    />
  );
};

function SubjectCombobox({
  value,
  onChange,
  subjects,
}: {
  value: string;
  onChange: (value: string) => void;
  subjects: string[];
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const typed = search.trim();

  const handleSelect = (val: string) => {
    onChange(val);
    setOpen(false);
    setSearch('');
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <FormControl>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className={cn(
              'border-ink/15 hover:bg-sheet/60 focus-visible:border-ink/40 focus-visible:ring-ink/15 h-10 w-full justify-between rounded-lg bg-white px-3 font-normal',
              !value && 'text-graphite/50'
            )}
          >
            <span className="truncate">{value || 'Chọn môn học'}</span>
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
            placeholder="Tìm hoặc gõ tên môn"
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty className="p-1">
              {typed ? (
                <button
                  type="button"
                  className="text-ink hover:bg-sheet flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium"
                  onClick={() => handleSelect(typed)}
                >
                  <Plus className="size-4" />
                  Dùng môn “{typed}”
                </button>
              ) : (
                <p className="text-graphite/60 py-2 text-center text-sm">
                  Không tìm thấy môn học
                </p>
              )}
            </CommandEmpty>
            <CommandGroup>
              {subjects.map((sub) => (
                <CommandItem
                  key={sub}
                  value={sub}
                  onSelect={() => handleSelect(sub)}
                >
                  <Check
                    className={cn(
                      'text-ink size-4',
                      value === sub ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  {sub}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
