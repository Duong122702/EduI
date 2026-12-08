import type { CSSProperties } from 'react';
import katex from 'katex';
import 'katex/contrib/mhchem';
import 'katex/dist/katex.min.css';

/**
 * Hình minh họa "bảng xanh, phấn trắng" cho panel trang đăng nhập:
 * hình vẽ và công thức của Toán, Vật lý, Hóa học.
 * Tọa độ theo viewBox 520 × 640; công thức đặt bằng % theo cùng hệ tọa độ.
 */

const W = 520;
const H = 640;
const CHALK = 'rgba(255,255,255,0.78)';
const CHALK_SOFT = 'rgba(255,255,255,0.4)';
const CHALK_YELLOW = '#f3d774';

const at = (x: number, y: number) => ({
  left: `${(x / W) * 100}%`,
  top: `${(y / H) * 100}%`,
});

const renderTex = (tex: string) =>
  katex.renderToString(tex, { throwOnError: false, output: 'html' });

interface Formula {
  tex: string;
  x: number;
  y: number;
  delay: number;
  size?: string;
  center?: boolean;
}

const FORMULAS: Formula[] = [
  { tex: '\\Delta = b^2 - 4ac', x: 30, y: 28, delay: 100, size: '1.25em' },
  { tex: 'E = mc^2', x: 262, y: 118, delay: 700 },
  { tex: '\\ce{2H2 + O2 -> 2H2O}', x: 250, y: 205, delay: 900 },
  { tex: 'a^2 + b^2 = c^2', x: 30, y: 308, delay: 500 },
  { tex: 'y = \\sin x', x: 268, y: 326, delay: 1100 },
  { tex: 'T = 2\\pi\\sqrt{\\dfrac{l}{g}}', x: 28, y: 562, delay: 1500 },
  { tex: '\\ce{C6H6}', x: 265, y: 584, delay: 1800, center: true },
  // Nhãn trên hình
  { tex: 'b', x: 16, y: 198, delay: 500, size: '0.85em' },
  { tex: 'a', x: 118, y: 276, delay: 500, size: '0.85em' },
  { tex: 'c', x: 132, y: 188, delay: 500, size: '0.85em' },
  { tex: 'l', x: 124, y: 440, delay: 1300, size: '0.85em' },
];

const RENDERED = FORMULAS.map((f) => ({ ...f, html: renderTex(f.tex) }));

// Đồ thị y = sin x: gốc (255, 410), biên độ 32, chu kỳ 120.
const SINE_PATH = Array.from({ length: 61 }, (_, i) => {
  const x = 255 + i * 4;
  const y = 410 - 32 * Math.sin(((x - 255) / 120) * 2 * Math.PI);
  return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
}).join(' ');

// Vòng benzen: tâm (265, 530), bán kính 34.
const HEXAGON = Array.from({ length: 6 }, (_, i) => {
  const a = ((-90 + i * 60) * Math.PI) / 180;
  return `${(265 + 34 * Math.cos(a)).toFixed(1)},${(530 + 34 * Math.sin(a)).toFixed(1)}`;
}).join(' ');

/** Nét vẽ phấn: hiện dần khi tải trang (tắt khi giảm chuyển động). */
const draw = (delay: number, duration = 900): CSSProperties => ({
  animationDelay: `${delay}ms`,
  animationDuration: `${duration}ms`,
});

const stroke = {
  fill: 'none',
  stroke: CHALK,
  strokeWidth: 2.2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function ChalkboardIllustration() {
  return (
    <figure
      className="@container relative mx-auto w-full"
      style={{
        aspectRatio: `${W} / ${H}`,
        maxWidth: `min(100%, calc((100vh - 200px) * ${W / H}))`,
      }}
      aria-label="Hình minh họa bảng phấn với công thức Toán, Vật lý và Hóa học"
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {/* Toán: tam giác vuông */}
        <path
          {...stroke}
          pathLength={1}
          className="sheet-draw"
          style={draw(200)}
          d="M40,150 L40,270 L210,270 Z"
        />
        <path
          {...stroke}
          stroke={CHALK_YELLOW}
          pathLength={1}
          className="sheet-draw"
          style={draw(700, 400)}
          d="M40,254 H56 V270"
        />

        {/* Vật lý: mô hình nguyên tử, quay chậm */}
        <g
          className="chalk-spin"
          style={{ transformBox: 'view-box', transformOrigin: '440px 85px' }}
        >
          {[0, 60, 120].map((deg, i) => (
            <g key={deg} transform={`rotate(${deg} 440 85)`}>
              <ellipse
                {...stroke}
                strokeWidth={1.6}
                pathLength={1}
                className="sheet-draw"
                style={draw(400 + i * 150)}
                cx={440}
                cy={85}
                rx={62}
                ry={20}
              />
              <circle
                cx={502}
                cy={85}
                r={4.5}
                fill={CHALK}
                className="chalk-fade"
                style={{ animationDelay: '1100ms' }}
              />
            </g>
          ))}
        </g>
        <circle
          cx={440}
          cy={85}
          r={7}
          fill={CHALK_YELLOW}
          className="chalk-fade"
          style={{ animationDelay: '400ms' }}
        />

        {/* Toán: trục tọa độ và đồ thị sin */}
        <g {...stroke} strokeWidth={1.6}>
          <path
            pathLength={1}
            className="sheet-draw"
            style={draw(800, 500)}
            d="M245,410 H505 M497,405 L505,410 L497,415"
          />
          <path
            pathLength={1}
            className="sheet-draw"
            style={draw(800, 500)}
            d="M255,465 V352 M250,360 L255,352 L260,360"
          />
        </g>
        <path
          {...stroke}
          pathLength={1}
          className="sheet-draw"
          style={draw(1000, 1200)}
          d={SINE_PATH}
        />

        {/* Vật lý: con lắc đơn */}
        <g {...stroke}>
          <path
            pathLength={1}
            className="sheet-draw"
            style={draw(1100, 500)}
            d="M60,385 H170 M72,385 L82,373 M92,385 L102,373 M112,385 L122,373 M132,385 L142,373 M152,385 L162,373"
          />
        </g>
        <line
          x1={115}
          y1={385}
          x2={115}
          y2={536}
          stroke={CHALK_SOFT}
          strokeWidth={1.4}
          strokeDasharray="4 6"
          className="chalk-fade"
          style={{ animationDelay: '1300ms' }}
        />
        <path
          d="M73.3,513.4 A135,135 0 0 0 156.7,513.4"
          fill="none"
          stroke={CHALK_YELLOW}
          strokeWidth={1.6}
          strokeDasharray="4 6"
          className="chalk-fade"
          style={{ animationDelay: '1300ms' }}
        />
        <g
          className="chalk-swing"
          style={{ transformBox: 'view-box', transformOrigin: '115px 385px' }}
        >
          <line {...stroke} x1={115} y1={385} x2={115} y2={509} />
          <circle {...stroke} fill="#0b4f4a" cx={115} cy={520} r={11} />
        </g>

        {/* Hóa học: vòng benzen */}
        <polygon
          {...stroke}
          pathLength={1}
          className="sheet-draw"
          style={draw(1400)}
          points={HEXAGON}
        />
        <circle
          {...stroke}
          strokeWidth={1.6}
          pathLength={1}
          className="sheet-draw"
          style={draw(1600, 600)}
          cx={265}
          cy={530}
          r={20}
        />

        {/* Hóa học: bình tam giác có bọt khí */}
        <path
          d="M367.6,555 H448.4 L464,592 Q468,602 456,602 H360 Q348,602 352,592 Z"
          fill={CHALK_YELLOW}
          fillOpacity={0.22}
          stroke={CHALK_YELLOW}
          strokeWidth={1.6}
          className="chalk-fade"
          style={{ animationDelay: '2000ms' }}
        />
        <path
          {...stroke}
          pathLength={1}
          className="sheet-draw"
          style={draw(1700, 1000)}
          d="M389,445 H427 M395,445 V490 L352,592 Q348,602 360,602 H456 Q468,602 464,592 L421,490 V445"
        />
        {[
          { cx: 392, cy: 588, r: 3.5, delay: 0 },
          { cx: 412, cy: 580, r: 2.5, delay: 800 },
          { cx: 432, cy: 590, r: 3, delay: 1600 },
        ].map((b) => (
          <circle
            key={b.cx}
            cx={b.cx}
            cy={b.cy}
            r={b.r}
            fill="none"
            stroke={CHALK}
            strokeWidth={1.3}
            className="chalk-bubble"
            style={{ animationDelay: `${2200 + b.delay}ms` }}
          />
        ))}
      </svg>

      {/* Công thức, dàn chữ bằng KaTeX */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 text-[3.3cqw] text-white/90"
      >
        {RENDERED.map((f) => (
          <span
            key={f.tex}
            className="chalk-fade absolute leading-none whitespace-nowrap"
            style={{
              ...at(f.x, f.y),
              fontSize: f.size,
              animationDelay: `${f.delay}ms`,
              transform: f.center ? 'translateX(-50%)' : undefined,
            }}
            dangerouslySetInnerHTML={{ __html: f.html }}
          />
        ))}
      </div>
    </figure>
  );
}

export default ChalkboardIllustration;
