import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../../components/ui/Button';
import { CustomIcon } from '../../../components/ui/CustomIcon';
import Logo from '../../../components/ui/Logo';
import NavItem from './components/NavItem';

const NAV_LINKS = [
  { href: '#features', label: 'Tính năng' },
  { href: '#tutorials', label: 'Hướng dẫn' },
];

function Header() {
  const [isOpen, setIsOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  // Chỉ hiện đường kẻ dưới header khi trang đã cuộn khỏi đầu.
  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const close = () => setIsOpen(false);

  return (
    <>
      {/* Lớp phủ nằm ngoài header: backdrop-blur của header giới hạn phần tử fixed bên trong */}
      {isOpen && (
        <div
          className="animate-in fade-in fixed inset-0 z-40 bg-black/30 duration-200 md:hidden"
          onClick={close}
          aria-hidden="true"
        />
      )}
      <header
        className={`sticky top-0 z-50 w-full border-b bg-white/90 backdrop-blur-md transition-colors duration-200 ${
          isScrolled || isOpen ? 'border-ink/10' : 'border-transparent'
        }`}
      >
        <div className="container mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4">
          <Link
            to="/"
            aria-label="ExamEdu, về trang chủ"
            className="text-ink focus-visible:ring-primary-dark/40 rounded-md outline-none focus-visible:ring-2"
          >
            <Logo as="span" />
          </Link>

          <nav
            aria-label="Điều hướng chính"
            className="mr-auto hidden items-center gap-8 text-[15px] font-medium md:flex"
          >
            {NAV_LINKS.map((link) => (
              <NavItem key={link.href} href={link.href}>
                {link.label}
              </NavItem>
            ))}
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            <Button
              asChild
              variant="ghost"
              size="lg"
              className="text-ink hover:bg-sheet hover:text-ink rounded-lg px-4 font-semibold"
            >
              <Link to="/auth">Đăng nhập</Link>
            </Button>
            <Button
              asChild
              size="lg"
              className="bg-ink hover:bg-ink/90 focus-visible:ring-primary-dark/40 rounded-lg px-5 font-semibold text-white"
            >
              <Link to="/auth">Đăng ký</Link>
            </Button>
          </div>

          <Button
            variant="ghost"
            size="icon-lg"
            onClick={() => setIsOpen((open) => !open)}
            aria-expanded={isOpen}
            aria-controls="mobile-menu"
            aria-label={isOpen ? 'Đóng menu' : 'Mở menu'}
            className="text-ink hover:bg-sheet rounded-lg md:hidden"
          >
            <CustomIcon name={isOpen ? 'iconClose' : 'iconBurger'} size="lg" />
          </Button>
        </div>

        {isOpen && (
          <div
            id="mobile-menu"
            className="animate-in fade-in slide-in-from-top-2 border-ink/10 absolute inset-x-0 top-16 border-b bg-white duration-200 motion-reduce:animate-none md:hidden"
          >
            <nav
              aria-label="Điều hướng chính"
              className="container mx-auto flex flex-col px-4 py-2 text-base font-medium"
            >
              {NAV_LINKS.map((link) => (
                <NavItem
                  key={link.href}
                  href={link.href}
                  onClick={close}
                  className="border-ink/15 border-b border-dashed py-4"
                >
                  {link.label}
                </NavItem>
              ))}
            </nav>
            <div className="container mx-auto grid grid-cols-2 gap-3 px-4 pt-3 pb-6">
              <Button
                asChild
                variant="outline"
                size="xl"
                className="border-ink/20 text-ink hover:bg-sheet rounded-lg bg-white font-semibold"
              >
                <Link to="/auth" onClick={close}>
                  Đăng nhập
                </Link>
              </Button>
              <Button
                asChild
                size="xl"
                className="bg-ink hover:bg-ink/90 rounded-lg font-semibold text-white"
              >
                <Link to="/auth" onClick={close}>
                  Đăng ký
                </Link>
              </Button>
            </div>
          </div>
        )}
      </header>
    </>
  );
}

export default Header;
