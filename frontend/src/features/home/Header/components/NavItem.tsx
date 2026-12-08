interface NavItemProps {
  children: React.ReactNode;
  href: string;
  className?: string;
  onClick?: () => void;
}

const NavItem: React.FC<NavItemProps> = ({
  children,
  href,
  className = '',
  onClick,
}) => {
  return (
    <a
      href={href}
      onClick={onClick}
      className={`text-graphite/70 hover:text-ink focus-visible:ring-primary-dark/40 rounded-md transition-colors outline-none focus-visible:ring-2 ${className}`}
    >
      {children}
    </a>
  );
};

export default NavItem;
