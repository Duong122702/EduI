import { CustomIcon } from '../../../components/ui/CustomIcon';
import Logo from '../../../components/ui/Logo';

interface FooterLink {
  label: string;
  href: string;
}

const LINK_GROUPS: { title: string; links: FooterLink[] }[] = [
  {
    title: 'Sản phẩm',
    links: [
      { label: 'Tính năng', href: '#features' },
      { label: 'Cho trường học', href: '#' },
      { label: 'Cho doanh nghiệp', href: '#' },
      { label: 'Bảng giá', href: '#' },
    ],
  },
  {
    title: 'Hỗ trợ',
    links: [
      { label: 'Hướng dẫn sử dụng', href: '#tutorials' },
      { label: 'Trung tâm trợ giúp', href: '#' },
      { label: 'Cộng đồng', href: '#' },
      { label: 'Tài liệu API', href: '#' },
    ],
  },
];

const linkClass =
  'text-graphite/70 hover:text-ink focus-visible:ring-primary-dark/40 rounded-sm transition-colors outline-none focus-visible:ring-2';

function Footer() {
  return (
    <footer className="bg-sheet text-graphite">
      <div className="container mx-auto max-w-7xl px-4 pt-16 pb-10">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <Logo as="span" className="text-ink" />
            <p className="text-graphite/70 mt-5 max-w-sm leading-relaxed">
              Tổ chức thi và kiểm tra trực tuyến: trộn đề, chống gian lận và
              chấm điểm tự động.
            </p>
          </div>

          <div className="grid gap-10 sm:grid-cols-3 lg:col-span-7">
            {LINK_GROUPS.map((group) => (
              <nav key={group.title} aria-label={group.title}>
                <h2 className="text-ink mb-4 text-sm font-bold">
                  {group.title}
                </h2>
                <ul className="space-y-3 text-sm">
                  {group.links.map((link) => (
                    <li key={link.label}>
                      <a href={link.href} className={linkClass}>
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}

            <div>
              <h2 className="text-ink mb-4 text-sm font-bold">Liên hệ</h2>
              <ul className="space-y-3 text-sm">
                <li className="flex items-center gap-2">
                  <CustomIcon
                    name="badgePhone"
                    size="sm"
                    className="text-primary-dark shrink-0"
                  />
                  <a href="tel:19001234" className={linkClass}>
                    1900 1234
                  </a>
                </li>
                <li className="flex items-center gap-2">
                  <CustomIcon
                    name="badgeLetter"
                    size="sm"
                    className="text-primary-dark shrink-0"
                  />
                  <a
                    href="mailto:duong.cv.hec@gmail.com"
                    className={`${linkClass} break-all`}
                  >
                    duong.cv.hec@gmail.com
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="border-ink/20 text-graphite/60 mt-14 flex flex-col gap-4 border-t border-dashed pt-6 text-sm md:flex-row md:items-center md:justify-between">
          <p>© {new Date().getFullYear()} ExamEdu. Bảo lưu mọi quyền.</p>
          <div className="flex gap-6">
            <a href="#" className={linkClass}>
              Điều khoản dịch vụ
            </a>
            <a href="#" className={linkClass}>
              Chính sách bảo mật
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
