import { CustomIcon } from './CustomIcon';

interface LogoProps {
  /** Thẻ cho chữ thương hiệu; dùng 'span' khi trang đã có h1 riêng. */
  as?: 'h1' | 'span';
  className?: string;
}

function Logo({ as: Tag = 'h1', className = '' }: LogoProps) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div className="bg-primary-dark radius-4 border-primary-dark flex h-8 w-8 items-center justify-center rounded-md border">
        <CustomIcon name="logo" className="h-5 w-5 text-white" />
      </div>
      <Tag className="text-xl font-bold">ExamEdu</Tag>
    </div>
  );
}

export default Logo;
