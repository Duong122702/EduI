import { NavLink } from 'react-router-dom';
import {
  CustomIcon,
  type CustomIconName,
} from '../../components/ui/CustomIcon';

interface NavItemDashProps {
  iconName: CustomIconName;
  title: string;
  to: string;
  /** Chỉ sáng khi URL khớp chính xác (dùng cho trang gốc /dashboard). */
  end?: boolean;
  onNavigate?: () => void;
}

const NavItem: React.FC<NavItemDashProps> = ({
  iconName,
  title,
  to,
  end = false,
  onNavigate,
}) => {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onNavigate}
      className={({ isActive }) =>
        `group focus-visible:ring-primary-dark/40 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors outline-none focus-visible:ring-2 ${
          isActive
            ? 'text-ink border-ink/10 border bg-white font-semibold shadow-[0_1px_2px_rgba(11,79,74,0.08)]'
            : 'text-graphite/70 hover:text-ink border border-transparent font-medium hover:bg-white/60'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <CustomIcon
            name={iconName}
            className={`h-5 w-5 shrink-0 ${isActive ? 'text-primary-dark' : 'text-graphite/50 group-hover:text-graphite/80'}`}
          />
          <span className="flex-1 truncate">{title}</span>
          {/* Ô đã tô, giống phiếu trả lời trắc nghiệm */}
          <span
            aria-hidden="true"
            className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border transition-colors ${
              isActive ? 'border-ink/30' : 'border-transparent'
            }`}
          >
            <span
              className={`bg-ink h-2 w-2 rounded-full transition-transform duration-200 motion-reduce:transition-none ${
                isActive ? 'scale-100' : 'scale-0'
              }`}
            />
          </span>
        </>
      )}
    </NavLink>
  );
};

export default NavItem;
