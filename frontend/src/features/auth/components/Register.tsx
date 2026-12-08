import { yupResolver } from '@hookform/resolvers/yup';
import { useForm } from 'react-hook-form';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Button } from '../../../components/ui/Button';
import {
  CustomIcon,
  type CustomIconName,
} from '../../../components/ui/CustomIcon';
import { useRegister } from '../../../hooks/Auth/useRegister';
import type { UserRole } from '../../../store/authStore';
import type { RegisterProps } from '../../../types/AuthTypes/register.type';
import { handleServerFormErrors } from '../../../utils/handleServerFormErrors';
import {
  registerSchema,
  type UserFormRegisterValues,
} from '../schemas/register.schema';
import { AuthAlert, AuthInput } from './AuthInput';
import {
  authCheckboxClass,
  authLabelClass,
  authSubmitClass,
} from './authStyles';

const ROLE_OPTIONS: {
  value: UserRole;
  title: string;
  description: string;
  icon: CustomIconName;
}[] = [
  {
    value: 'teacher',
    title: 'Giáo viên',
    description: 'Soạn đề, mở phòng thi',
    icon: 'iconRepresent',
  },
  {
    value: 'student',
    title: 'Học sinh',
    description: 'Vào thi bằng mã phòng',
    icon: 'logo',
  },
];

function Register({ currentTab, onGoToLogin }: RegisterProps) {
  const {
    mutate: registerApi,
    isPending,
    isSuccess,
    data: response,
    isError,
    error,
  } = useRegister();

  const form = useForm<UserFormRegisterValues>({
    resolver: yupResolver(registerSchema),
    defaultValues: {
      email: '',
      fullName: '',
      password: '',
      role: 'teacher',
      acceptTerms: false,
    },
  });

  const onSubmit = (data: UserFormRegisterValues) => {
    registerApi(data, {
      onError: (err) => {
        if (err.details) {
          handleServerFormErrors(err, form.setError);
        }
      },
    });
  };

  if (currentTab !== 'regis') return null;

  if (isSuccess && response) {
    const registeredEmail = response.data.data.email;
    return (
      <div
        role="status"
        className="border-ink/15 bg-sheet rounded-xl border p-6"
      >
        <span className="bg-ink mb-4 flex h-11 w-11 items-center justify-center rounded-full text-white">
          <CustomIcon name="badgeLetter" size="md" aria-hidden="true" />
        </span>
        <h3 className="text-ink text-lg font-bold">Kiểm tra hộp thư của bạn</h3>
        <p className="text-graphite/80 mt-2 leading-relaxed">
          Liên kết kích hoạt đã được gửi tới{' '}
          <span className="text-ink font-semibold break-all">
            {registeredEmail}
          </span>
          . Mở liên kết đó để kích hoạt tài khoản, rồi quay lại đăng nhập.
        </p>
        <p className="text-graphite/60 mt-2 text-sm">
          Không thấy thư? Xem trong mục thư rác hoặc quảng cáo.
        </p>
        {onGoToLogin && (
          <Button
            type="button"
            onClick={onGoToLogin}
            className={`${authSubmitClass} mt-6`}
          >
            Đến trang đăng nhập
          </Button>
        )}
      </div>
    );
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-5"
        noValidate
      >
        {isError && (
          <AuthAlert>
            {error?.message || 'Không tạo được tài khoản. Hãy thử lại.'}
          </AuthAlert>
        )}

        <FormField
          control={form.control}
          name="role"
          render={({ field }) => (
            <FormItem>
              <fieldset>
                <legend className={`${authLabelClass} mb-2`}>Bạn là</legend>
                <div className="grid grid-cols-2 gap-3">
                  {ROLE_OPTIONS.map((option) => {
                    const isChecked = field.value === option.value;
                    return (
                      <label
                        key={option.value}
                        className={`has-[:focus-visible]:ring-primary-dark/40 relative flex cursor-pointer flex-col rounded-lg border p-3.5 transition-colors has-[:focus-visible]:ring-2 ${
                          isChecked
                            ? 'border-ink bg-sheet'
                            : 'border-ink/15 hover:border-ink/35 bg-white'
                        }`}
                      >
                        <input
                          type="radio"
                          name={field.name}
                          value={option.value}
                          checked={isChecked}
                          onChange={() => field.onChange(option.value)}
                          onBlur={field.onBlur}
                          className="sr-only"
                        />
                        {/* Ô tròn kiểu phiếu trắc nghiệm */}
                        <span
                          aria-hidden="true"
                          className={`absolute top-3.5 right-3.5 flex h-4 w-4 items-center justify-center rounded-full border ${
                            isChecked ? 'border-ink' : 'border-graphite/30'
                          }`}
                        >
                          <span
                            className={`bg-ink h-2.5 w-2.5 rounded-full transition-transform duration-150 motion-reduce:transition-none ${
                              isChecked ? 'scale-100' : 'scale-0'
                            }`}
                          />
                        </span>
                        <CustomIcon
                          name={option.icon}
                          aria-hidden="true"
                          className={`mb-2 h-5 w-5 ${isChecked ? 'text-primary-dark' : 'text-graphite/40'}`}
                        />
                        <span className="text-ink text-sm font-semibold">
                          {option.title}
                        </span>
                        <span className="text-graphite/60 mt-0.5 text-xs leading-snug">
                          {option.description}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="fullName"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={authLabelClass}>Họ và tên</FormLabel>
              <FormControl>
                <AuthInput
                  icon="iconAvatar"
                  type="text"
                  autoComplete="name"
                  placeholder="Nguyễn Văn An"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={authLabelClass}>Email</FormLabel>
              <FormControl>
                <AuthInput
                  icon="badgeLetter"
                  type="email"
                  autoComplete="email"
                  placeholder="ban@truonghoc.edu.vn"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel className={authLabelClass}>Mật khẩu</FormLabel>
              <FormControl>
                <AuthInput
                  icon="iconLock"
                  revealable
                  autoComplete="new-password"
                  placeholder="Ít nhất 8 ký tự"
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="acceptTerms"
          render={({ field }) => (
            <FormItem className="space-y-1">
              <div className="flex items-start gap-2.5">
                <FormControl>
                  <input
                    type="checkbox"
                    className={authCheckboxClass}
                    checked={field.value}
                    onChange={field.onChange}
                  />
                </FormControl>
                <FormLabel className="text-graphite/80 cursor-pointer text-sm leading-snug font-normal">
                  <span>
                    Tôi đồng ý với{' '}
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary-dark hover:text-ink font-medium underline underline-offset-2"
                    >
                      Điều khoản dịch vụ
                    </a>{' '}
                    và{' '}
                    <a
                      href="/privacy"
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary-dark hover:text-ink font-medium underline underline-offset-2"
                    >
                      Chính sách bảo mật
                    </a>
                  </span>
                </FormLabel>
              </div>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button type="submit" className={authSubmitClass} disabled={isPending}>
          {isPending ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
        </Button>
      </form>
    </Form>
  );
}

export default Register;
