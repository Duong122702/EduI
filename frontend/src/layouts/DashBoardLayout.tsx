import { useEffect, useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { CustomIcon, type CustomIconName } from '../components/ui/CustomIcon';
import Logo from '../components/ui/Logo';
import { useAuthStore, type UserRole } from '../store/authStore';
import NavItem from './components/NavItem';

interface NavEntry {
  iconName: CustomIconName;
  title: string;
  to: string;
  end?: boolean;
}

const NAV_BY_ROLE: Record<UserRole, NavEntry[]> = {
  teacher: [
    {
      iconName: 'iconDashboard',
      title: 'Tổng quan',
      to: '/dashboard',
      end: true,
    },
    {
      iconName: 'iconDocument',
      title: 'Đề thi',
      to: '/dashboard/exams',
    },
    {
      iconName: 'iconCalender',
      title: 'Phòng thi',
      to: '/dashboard/rooms',
    },
    {
      iconName: 'iconDatabase',
      title: 'Ngân hàng câu hỏi',
      to: '/dashboard/questions',
    },
    { iconName: 'iconGroup', title: 'Thí sinh', to: '/dashboard/students' },
    {
      iconName: 'iconUp',
      title: 'Kết quả & phổ điểm',
      to: '/dashboard/results',
    },
  ],
  student: [
    {
      iconName: 'iconDashboard',
      title: 'Tổng quan',
      to: '/dashboard',
      end: true,
    },
    {
      iconName: 'iconDocument',
      title: 'Vào phòng thi',
      to: '/dashboard/join',
    },
    { iconName: 'iconCalender', title: 'Lịch thi', to: '/dashboard/schedule' },
    { iconName: 'iconWeight', title: 'Ôn luyện', to: '/dashboard/practice' },
    {
      iconName: 'iconClock',
      title: 'Lịch sử & phổ điểm',
      to: '/dashboard/history',
    },
  ],
};

const ROLE_LABEL: Record<UserRole, string> = {
  teacher: 'Giáo viên',
  student: 'Học sinh',
};

/** Tên tiếng Việt: lấy chữ cái đầu của tên gọi (từ cuối cùng). */
function getInitial(name?: string) {
  const lastWord = name?.trim().split(/\s+/).pop();
  return lastWord ? lastWord.charAt(0).toUpperCase() : '?';
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const user = useAuthStore((state) => state.user);
  const role = useAuthStore((state) => state.role);
  const logout = useAuthStore((state) => state.logout);
  const navItems = NAV_BY_ROLE[role ?? 'student'];

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-16 shrink-0 items-center px-5">
        <Link
          to="/dashboard"
          onClick={onNavigate}
          aria-label="ExamEdu, về trang tổng quan"
          className="text-ink focus-visible:ring-primary-dark/40 rounded-md outline-none focus-visible:ring-2"
        >
          <Logo as="span" />
        </Link>
      </div>

      <nav
        aria-label="Điều hướng dashboard"
        className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
      >
        {navItems.map((item) => (
          <NavItem
            key={item.to}
            iconName={item.iconName}
            title={item.title}
            to={item.to}
            end={item.end}
            onNavigate={onNavigate}
          />
        ))}
      </nav>

      <div className="border-ink/15 mx-3 mb-3 flex items-center gap-3 border-t border-dashed px-2 pt-4 pb-1">
        <span
          aria-hidden="true"
          className="bg-ink flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
        >
          {getInitial(user?.name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-ink truncate text-sm font-semibold">
            {user?.name ?? 'Người dùng'}
          </p>
          <p className="text-graphite/60 truncate text-xs" title={user?.email}>
            {role ? ROLE_LABEL[role] : ''}
            {user?.email ? `, ${user.email}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          aria-label="Đăng xuất"
          title="Đăng xuất"
          className="text-graphite/50 hover:text-pen focus-visible:ring-primary-dark/40 shrink-0 rounded-lg p-2 transition-colors outline-none hover:bg-white focus-visible:ring-2"
        >
          <CustomIcon name="iconLogout" className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

export const DashBoardLayout = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const closeMenu = () => setIsMenuOpen(false);

  useEffect(() => {
    if (!isMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMenuOpen]);

  return (
    <div className="font-display text-graphite min-h-screen bg-white antialiased md:flex">
      {/* Desktop: sidebar cố định */}
      <aside className="bg-sheet border-ink/10 sticky top-0 hidden h-screen w-64 shrink-0 border-r md:block">
        <SidebarContent />
      </aside>

      {/* Mobile: thanh trên cùng + ngăn kéo */}
      <div className="border-ink/10 sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-white/90 px-2 backdrop-blur-md md:hidden">
        <button
          type="button"
          onClick={() => setIsMenuOpen(true)}
          aria-label="Mở menu"
          aria-expanded={isMenuOpen}
          aria-controls="dashboard-drawer"
          className="text-ink hover:bg-sheet focus-visible:ring-primary-dark/40 rounded-lg p-2 outline-none focus-visible:ring-2"
        >
          <CustomIcon name="iconBurger" size="lg" />
        </button>
        <Link to="/dashboard" className="text-ink">
          <Logo as="span" />
        </Link>
      </div>

      <div
        className={`fixed inset-0 z-40 bg-black/30 transition-opacity duration-200 motion-reduce:transition-none md:hidden ${
          isMenuOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        onClick={closeMenu}
        aria-hidden="true"
      />
      <aside
        id="dashboard-drawer"
        inert={!isMenuOpen}
        className={`bg-sheet fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] shadow-xl transition-transform duration-200 ease-out motion-reduce:transition-none md:hidden ${
          isMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <button
          type="button"
          onClick={closeMenu}
          aria-label="Đóng menu"
          className="text-graphite/60 hover:text-ink focus-visible:ring-primary-dark/40 absolute top-3.5 right-3 rounded-lg p-1.5 outline-none hover:bg-white focus-visible:ring-2"
        >
          <CustomIcon name="iconClose" size="md" />
        </button>
        <SidebarContent onNavigate={closeMenu} />
      </aside>

      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-7xl p-2 md:p-4">
          <Outlet />
        </div>
      </main>
    </div>
  );
};

export default DashBoardLayout;
