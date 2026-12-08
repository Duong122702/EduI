import { useState } from 'react';
import { Link } from 'react-router-dom';
import Logo from '../../components/ui/Logo';
import Login from '../../features/auth/components/Login';
import Register from '../../features/auth/components/Register';
import ChalkboardIllustration from '../../features/auth/components/ChalkboardIllustration';

type AuthTab = 'login' | 'regis';

const TABS: { id: AuthTab; label: string }[] = [
  { id: 'login', label: 'Đăng nhập' },
  { id: 'regis', label: 'Đăng ký' },
];

const COPY: Record<AuthTab, { title: string; subtitle: string }> = {
  login: {
    title: 'Đăng nhập',
    subtitle: 'Dùng email và mật khẩu bạn đã đăng ký.',
  },
  regis: {
    title: 'Tạo tài khoản',
    subtitle: 'Miễn phí cho cả giáo viên và học sinh.',
  },
};

function Auth() {
  const [currentTab, setCurrentTab] = useState<AuthTab>('login');
  const copy = COPY[currentTab];

  return (
    <div className="font-display text-graphite min-h-screen bg-white antialiased lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Panel thương hiệu: chỉ hiện từ lg */}
      <aside className="bg-ink relative hidden flex-col justify-between overflow-hidden px-12 py-10 lg:sticky lg:top-0 lg:flex lg:h-screen xl:px-16">
        {/* Ánh đèn nhẹ trên mặt bảng */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 70% 55% at 35% 30%, rgba(255,255,255,0.07), transparent 70%)',
          }}
        />

        <Link
          to="/"
          aria-label="ExamEdu, về trang chủ"
          className="relative w-fit rounded-md text-white outline-none focus-visible:ring-2 focus-visible:ring-white/50"
        >
          <Logo as="span" />
        </Link>

        <div className="relative flex min-h-0 flex-1 items-center py-6">
          <ChalkboardIllustration />
        </div>

        <p className="relative max-w-md leading-relaxed text-white/70 [@media(max-height:760px)]:hidden">
          Đề thi cho mọi môn học, từ phương trình bậc hai đến cân bằng phản ứng
          hóa học.
        </p>
      </aside>

      {/* Form */}
      <main className="flex min-h-screen flex-col px-5 py-8 sm:px-10 lg:min-h-0 lg:py-10">
        <Link
          to="/"
          aria-label="ExamEdu, về trang chủ"
          className="text-ink focus-visible:ring-primary-dark/40 w-fit rounded-md outline-none focus-visible:ring-2 lg:hidden"
        >
          <Logo as="span" />
        </Link>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="text-ink text-3xl font-extrabold tracking-tight">
            {copy.title}
          </h1>
          <p className="text-graphite/70 mt-2">{copy.subtitle}</p>

          <div
            role="tablist"
            aria-label="Đăng nhập hoặc đăng ký"
            className="bg-sheet border-ink/10 mt-8 mb-8 grid grid-cols-2 gap-1 rounded-lg border p-1"
          >
            {TABS.map((tab) => {
              const isActive = currentTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`auth-tab-${tab.id}`}
                  aria-selected={isActive}
                  aria-controls="auth-panel"
                  onClick={() => setCurrentTab(tab.id)}
                  className={`focus-visible:ring-primary-dark/40 h-9 rounded-md text-sm font-semibold transition-colors outline-none focus-visible:ring-2 ${
                    isActive
                      ? 'text-ink bg-white shadow-[0_1px_2px_rgba(11,79,74,0.12)]'
                      : 'text-graphite/60 hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div
            id="auth-panel"
            role="tabpanel"
            aria-labelledby={`auth-tab-${currentTab}`}
          >
            <Login currentTab={currentTab} />
            <Register
              currentTab={currentTab}
              onGoToLogin={() => setCurrentTab('login')}
            />
          </div>
        </div>

        <p className="text-graphite/50 text-center text-xs">
          © {new Date().getFullYear()} ExamEdu
        </p>
      </main>
    </div>
  );
}

export default Auth;
