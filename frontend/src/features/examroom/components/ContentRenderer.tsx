import { BlockMath, InlineMath } from 'react-katex';
import { MixedContent } from '@/components/ui/MixedContent';
import { cn } from '@/lib/utils';
import { splitLatexContent } from '@/utils/latexContent';
/**
 * Không có ký hiệu LaTeX (\ ^ _ { }) và có ít nhất hai từ liền nhau -> là câu
 * chữ, không phải công thức. Biểu thức ngắn như "x + 1" vẫn hiển thị bằng KaTeX.
 * Chỗ trống điền từ "___" không tính là chỉ số dưới.
 */
const isPlainProse = (text: string) =>
  !/[\\^_{}]/.test(text.replace(/_{2,}/g, '')) &&
  /\p{L}{2,}\s+\p{L}{2,}/u.test(text);

interface ContentRendererProps {
  content: string;
  block?: boolean;
  className?: string;
  imageUrl?: string | null;
}

export const ContentRenderer = ({
  content,
  block = false,
  className,
  imageUrl,
}: ContentRendererProps) => {
  if (!content && !imageUrl) return null;
  const renderParsedContent = (text: string) => {
    // Nội dung trích xuất từ PDF là văn bản thường xen công thức $...$
    // (khác nội dung nhập bằng MathInput là LaTeX thuần) -> render dạng hỗn hợp.
    if (text.includes('$')) {
      return <MixedContent content={text} className="whitespace-pre-line" />;
    }

    // Văn bản thường (vd. câu tiếng Anh, đoạn văn đọc hiểu) không có ký hiệu
    // LaTeX nào: đưa vào KaTeX sẽ mất dấu cách và in nghiêng cả câu.
    if (isPlainProse(text)) {
      return <span className="whitespace-pre-line">{text}</span>;
    }

    // Nội dung nhập bằng MathInput: chữ trong \text{...} xen công thức.
    const segments = splitLatexContent(text);
    if (block && segments.length === 1 && segments[0].type === 'math') {
      return (
        <BlockMath
          math={segments[0].value}
          renderError={() => <span>{segments[0].value}</span>}
        />
      );
    }
    return segments.map((seg, index) =>
      seg.type === 'text' ? (
        <span key={index} className="whitespace-pre-line">
          {seg.value}
        </span>
      ) : (
        <InlineMath
          key={index}
          math={seg.value}
          // Công thức lỗi cú pháp: hiện nguyên văn thay vì báo lỗi đỏ.
          renderError={() => <span>{seg.value}</span>}
        />
      )
    );
  };

  const Wrapper = (block ? 'div' : 'span') as keyof JSX.IntrinsicElements;
  return (
    <Wrapper
      className={cn(
        'text-gray-800',
        // Công thức dài hơn khung -> cuộn ngang trong khung thay vì tràn ra ngoài.
        block && 'math-scroll block',
        className
      )}
    >
      {content && renderParsedContent(content)}
      {/* 2. Hiển thị phần ảnh (nếu có) */}
      {imageUrl &&
        (block ? (
          <img
            src={imageUrl}
            alt="Hình ảnh minh họa toán học"
            className="mx-auto mt-4 max-h-80 max-w-full rounded-lg border border-gray-100 object-contain shadow-sm"
          />
        ) : (
          <img
            src={imageUrl}
            alt="Hình minh họa"
            className="ml-2 inline-block h-6 w-auto rounded align-middle"
          />
        ))}
    </Wrapper>
  );
};
