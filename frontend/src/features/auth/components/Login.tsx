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
import { useLogin } from '../../../hooks/Auth/useLogin';
import type { LoginProps } from '../../../types/AuthTypes/login.type';
import { handleServerFormErrors } from '../../../utils/handleServerFormErrors';
import { loginSchema, type UserFormLoginValues } from '../schemas/login.schema';
import { AuthAlert, AuthInput } from './AuthInput';
import {
  authCheckboxClass,
  authLabelClass,
  authSubmitClass,
} from './authStyles';

function Login({ currentTab }: LoginProps) {
  const { mutate: login, isPending, error, isError } = useLogin();

  const form = useForm<UserFormLoginValues>({
    resolver: yupResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
      acceptTerms: false, // ghi nhớ đăng nhập
    },
  });

  const onSubmit = (data: UserFormLoginValues) => {
    login(
      {
        email: data.email,
        password: data.password,
        isKeepLogin: data.acceptTerms ?? false,
      },
      {
        onError: (error) => {
          if (error.details) {
            handleServerFormErrors(error, form.setError);
          }
        },
      }
    );
  };

  if (currentTab !== 'login') return null;
  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-5"
        noValidate
      >
        {isError && <AuthAlert>{error.message}</AuthAlert>}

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
              <div className="flex items-center justify-between">
                <FormLabel className={authLabelClass}>Mật khẩu</FormLabel>
                <a
                  href="#"
                  className="text-primary-dark hover:text-ink focus-visible:ring-primary-dark/40 rounded-sm text-sm font-medium outline-none focus-visible:ring-2"
                >
                  Quên mật khẩu?
                </a>
              </div>
              <FormControl>
                <AuthInput
                  icon="iconLock"
                  revealable
                  autoComplete="current-password"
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
            <FormItem className="flex flex-row items-start gap-2.5 space-y-0">
              <FormControl>
                <input
                  type="checkbox"
                  className={authCheckboxClass}
                  checked={field.value}
                  onChange={field.onChange}
                />
              </FormControl>
              <FormLabel className="text-graphite/80 cursor-pointer text-sm font-normal">
                Ghi nhớ đăng nhập trong 30 ngày
              </FormLabel>
            </FormItem>
          )}
        />

        <Button type="submit" className={authSubmitClass} disabled={isPending}>
          {isPending ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </Button>
      </form>
    </Form>
  );
}

export default Login;
