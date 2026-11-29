import { InlineMath, BlockMath } from 'react-katex';
import 'katex/dist/katex.min.css';

interface MixedContentProps {
  content: string;
  className?: string;
}

type Segment =
  | { type: 'text'; value: string }
  | { type: 'inline-math'; value: string }
  | { type: 'block-math'; value: string };

function parseContent(text: string): Segment[] {
  const segments: Segment[] = [];
  const regex = /\$\$([\s\S]*?)\$\$|\$((?:[^$\\]|\\.)+?)\$/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }
    if (match[1] !== undefined) {
      segments.push({ type: 'block-math', value: match[1].trim() });
    } else if (match[2] !== undefined) {
      segments.push({ type: 'inline-math', value: match[2].trim() });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return segments;
}

export function MixedContent({ content, className }: MixedContentProps) {
  if (!content) return null;

  const segments = parseContent(content);

  return (
    <span className={className}>
      {segments.map((seg, i) => {
        if (seg.type === 'block-math') {
          return (
            <BlockMath
              key={i}
              math={seg.value}
              renderError={() => <span className="text-red-500">{`$$${seg.value}$$`}</span>}
            />
          );
        }
        if (seg.type === 'inline-math') {
          return (
            <InlineMath
              key={i}
              math={seg.value}
              renderError={() => <span className="text-red-500">{`$${seg.value}$`}</span>}
            />
          );
        }
        return <span key={i}>{seg.value}</span>;
      })}
    </span>
  );
}
