import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { normalizeRoomCode } from '@/hooks/StudentExam/useStudentRoom';
import { cn } from '@/lib/utils';

interface JoinCodeFormProps {
  defaultCode?: string;
  className?: string;
  /** Ô lớn ở trang Vào phòng thi; nhỏ gọn khi đặt trong thẻ ở trang tổng quan. */
  size?: 'lg' | 'md';
}

/** Ô nhập mã phòng giáo viên gửi. Gõ thường, có dấu cách hay gạch nối đều được. */
export function JoinCodeForm({
  defaultCode = '',
  className,
  size = 'lg',
}: JoinCodeFormProps) {
  const navigate = useNavigate();
  const inputId = useId();
  const [code, setCode] = useState(defaultCode);
  const [touched, setTouched] = useState(false);
  const normalized = normalizeRoomCode(code);
  const invalid = touched && normalized.length === 0;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (!normalized) return;
    navigate(`/dashboard/join/${normalized}`);
  };

  return (
    <form onSubmit={onSubmit} noValidate className={className}>
      <label
        htmlFor={inputId}
        className="text-graphite mb-1.5 block text-sm font-medium"
      >
        Mã phòng thi
      </label>
      <div className="flex gap-2">
        <input
          id={inputId}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={32}
          placeholder="VD: K7Q2MX"
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${inputId}-error` : undefined}
          className={cn(
            'border-ink/20 focus:border-ink focus-visible:ring-ink/20 text-ink min-w-0 flex-1 rounded-xl border bg-white px-4 font-semibold tracking-[0.2em] uppercase outline-none placeholder:font-normal placeholder:tracking-normal placeholder:normal-case focus-visible:ring-2',
            size === 'lg' ? 'h-12 text-lg' : 'h-10',
            invalid && 'border-pen'
          )}
        />
        <Button
          type="submit"
          variant="dark"
          size={size === 'lg' ? 'xl' : 'lg'}
          className="rounded-xl"
        >
          Tìm phòng
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
      {invalid && (
        <p id={`${inputId}-error`} className="text-pen mt-1.5 text-sm">
          Nhập mã phòng giáo viên gửi cho bạn.
        </p>
      )}
    </form>
  );
}
