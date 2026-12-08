import { useState, type ComponentProps } from 'react';
import {
  CustomIcon,
  type CustomIconName,
} from '../../../components/ui/CustomIcon';
import { Input } from '../../../components/ui/Input';

interface AuthInputProps extends ComponentProps<'input'> {
  icon: CustomIconName;
  /** Ô mật khẩu: thêm nút hiện/ẩn. */
  revealable?: boolean;
}

/**
 * Ô nhập có icon cho form đăng nhập/đăng ký. Đặt trực tiếp trong FormControl:
 * id, aria-invalid và aria-describedby sẽ được gắn vào chính thẻ input.
 */
export function AuthInput({
  icon,
  revealable = false,
  type,
  className = '',
  ...props
}: AuthInputProps) {
  const [isRevealed, setIsRevealed] = useState(false);
  const inputType = revealable ? (isRevealed ? 'text' : 'password') : type;

  return (
    <div className="relative">
      <CustomIcon
        name={icon}
        aria-hidden="true"
        className="text-graphite/40 pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
      />
      <Input
        type={inputType}
        className={`border-ink/20 text-ink placeholder:text-graphite/35 focus-visible:border-primary-dark focus-visible:ring-primary-dark/15 h-11 rounded-lg bg-white pl-11 text-[15px] focus-visible:ring-4 ${revealable ? 'pr-11' : 'pr-3.5'} ${className}`}
        {...props}
      />
      {revealable && (
        <button
          type="button"
          onClick={() => setIsRevealed((v) => !v)}
          aria-label={isRevealed ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          aria-pressed={isRevealed}
          className={`focus-visible:ring-primary-dark/40 absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-2 transition-colors outline-none focus-visible:ring-2 ${
            isRevealed
              ? 'text-primary-dark'
              : 'text-graphite/40 hover:text-graphite/70'
          }`}
        >
          <CustomIcon name="iconEyes" size="md" />
        </button>
      )}
    </div>
  );
}

export function AuthAlert({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="alert"
      className="border-pen/20 bg-pen/5 text-pen mb-6 rounded-lg border px-4 py-3 text-sm font-medium"
    >
      {children}
    </div>
  );
}
