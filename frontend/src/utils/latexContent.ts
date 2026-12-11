/**
 * Tách nội dung câu hỏi nhập bằng MathInput (LaTeX, chữ nằm trong \text{...})
 * thành các đoạn chữ và đoạn công thức để hiển thị: chữ được xuống dòng tự
 * nhiên, công thức đi qua KaTeX.
 */
export type ContentSegment = { type: 'text' | 'math'; value: string };

/** Tên hàm / đơn vị viết liền trong công thức, không phải chữ thường. */
const MATH_WORDS = new Set([
  'sin',
  'cos',
  'tan',
  'cot',
  'sec',
  'csc',
  'arcsin',
  'arccos',
  'arctan',
  'sinh',
  'cosh',
  'tanh',
  'log',
  'lg',
  'ln',
  'exp',
  'lim',
  'max',
  'min',
  'sup',
  'inf',
  'det',
  'gcd',
  'lcm',
  'mod',
  'deg',
  'dim',
  'ker',
  'arg',
]);

const LETTERS = /^\p{L}+/u;
const ASCII = /^[\x00-\x7f]*$/;

/**
 * Một từ nằm trong vùng công thức là chữ thường nếu có dấu tiếng Việt (chữ
 * Latin ngoài bảng ASCII, không tính chữ Hy Lạp), hoặc là từ ASCII từ 3 chữ
 * cái có chữ thường và không phải tên hàm. "x", "AB", "dx", "sin" vẫn là công thức.
 */
function isProseWord(word: string) {
  if (!ASCII.test(word)) return /^\p{Script=Latin}+$/u.test(word);
  return (
    word.length >= 3 &&
    /[a-z]/.test(word) &&
    !MATH_WORDS.has(word.toLowerCase())
  );
}

/** Tách chữ thường (vd. "khi", "với mọi") lọt vào giữa công thức ra ngoài. */
function splitMath(src: string): ContentSegment[] {
  const out: ContentSegment[] = [];
  let math = '';
  let depth = 0;
  let i = 0;

  const pushMath = () => {
    if (math) out.push({ type: 'math', value: math });
    math = '';
  };

  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') {
      // Lệnh LaTeX (\frac, \alpha...) hoặc ký tự thoát (\{, \,): giữ nguyên.
      const command = /^\\(?:[a-zA-Z]+|[\s\S])/.exec(src.slice(i))![0];
      math += command;
      i += command.length;
      continue;
    }
    if (ch === '{') depth++;
    if (ch === '}') depth = Math.max(0, depth - 1);

    const word = depth === 0 ? LETTERS.exec(src.slice(i))?.[0] : undefined;
    if (!word) {
      math += ch;
      i++;
      continue;
    }
    // Ký tự đứng ngay trước là ^ hoặc _ -> từ này là số mũ / chỉ số.
    if (!isProseWord(word) || /[\^_]\s*$/.test(math)) {
      math += word;
      i += word.length;
      continue;
    }

    // Gom các từ chữ liền nhau thành một đoạn, kèm dấu câu và dấu cách xung quanh.
    let end = i + word.length;
    for (;;) {
      const next = /^([\s,.;:!?]+)(\p{L}+)/u.exec(src.slice(end));
      if (!next || !isProseWord(next[2])) break;
      end += next[0].length;
    }
    end += /^[\s,.;:!?]*/.exec(src.slice(end))![0].length;
    const lead = /\s*$/.exec(math)![0];
    math = math.slice(0, math.length - lead.length);
    pushMath();
    out.push({ type: 'text', value: lead + src.slice(i, end) });
    i = end;
  }
  pushMath();
  return out;
}

export function splitLatexContent(text: string): ContentSegment[] {
  const raw: ContentSegment[] = [];
  let math = '';
  let i = 0;
  while (i < text.length) {
    if (text.startsWith('\\text{', i)) {
      // Tìm ngoặc đóng tương ứng, cho phép ngoặc lồng bên trong.
      let depth = 1;
      let j = i + '\\text{'.length;
      for (; j < text.length && depth > 0; j++) {
        if (text[j] === '\\') j++;
        else if (text[j] === '{') depth++;
        else if (text[j] === '}') depth--;
      }
      raw.push(...splitMath(math));
      math = '';
      raw.push({
        type: 'text',
        value: text.slice(i + '\\text{'.length, depth === 0 ? j - 1 : j),
      });
      i = j;
      continue;
    }
    math += text[i];
    i++;
  }
  raw.push(...splitMath(math));

  // KaTeX bỏ dấu cách ở đầu/cuối công thức -> chuyển chúng sang phần chữ để
  // chữ không dính vào công thức; gộp các đoạn chữ liền nhau.
  const segments: ContentSegment[] = [];
  const push = (s: ContentSegment) => {
    if (!s.value) return;
    const last = segments[segments.length - 1];
    if (last && last.type === 'text' && s.type === 'text')
      last.value += s.value;
    else segments.push({ ...s });
  };
  for (const seg of raw) {
    if (seg.type === 'text') {
      push(seg);
      continue;
    }
    const body = seg.value.trim();
    if (/^\s/.test(seg.value)) push({ type: 'text', value: ' ' });
    push({ type: 'math', value: body });
    if (body && /\s$/.test(seg.value)) push({ type: 'text', value: ' ' });
  }
  return segments;
}
