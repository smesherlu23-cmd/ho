import { SvgPath } from '../model/pathSink';
import { type ToolKind, shapeSpec } from '../model/shapes';
import type { Bounds } from '../model/types';

const VIEW = 24;

/** Рамка иконки по пропорциям фигуры: широкая, квадратная или высокая. */
function iconBox(kind: ToolKind): Bounds {
  const { w, h } = shapeSpec(kind).size;
  const aspect = w / h;
  if (kind.startsWith('ui')) {
    const width = aspect < 0.77 ? 13 : aspect < 1.3 ? 22 : 38;
    const height = aspect > 2 ? 14 : 22;
    return { x: (VIEW - width) / 2, y: (VIEW - height) / 2, w: width, h: height };
  }
  const [bw, bh] = aspect > 1.3 ? [20, 13] : aspect < 0.77 ? [12, 20] : [17, 17];
  return { x: (VIEW - bw) / 2, y: (VIEW - bh) / 2, w: bw, h: bh };
}

/** Иконка фигуры для панели: тот же контур, что на холсте, только маленький. */
export function ShapeIcon({ kind }: { kind: ToolKind }) {
  const spec = shapeSpec(kind);
  if (spec.logo)
    return (
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
        <rect width="24" height="24" fill="#ffffff" rx="3" />
        <path transform="translate(2 2) scale(.8333)" fill={spec.logo.color} d={spec.logo.path} />
      </svg>
    );
  const box = iconBox(kind);
  const outline = new SvgPath();
  spec.outline(outline, box);
  const details = new SvgPath();
  spec.details?.(details, box, spec.initial?.checked);
  const component = kind.startsWith('ui');
  if (!spec.rows && spec.initial?.text) {
    const area = spec.textBox(box);
    const x = area.x + area.w * (spec.initial.align === 'left' ? 0.12 : 0.26);
    details.moveTo(x, area.y + area.h / 2);
    details.lineTo(x + area.w * 0.48, area.y + area.h / 2);
  }
  if (spec.text === 'compartments') {
    // Секции класса на холсте рисует текст; в иконке их обозначают две линии.
    for (const share of [0.3, 0.62]) {
      details.moveTo(box.x, box.y + box.h * share);
      details.lineTo(box.x + box.w, box.y + box.h * share);
    }
  }
  const hasDetails =
    spec.details !== undefined || spec.text === 'compartments' || spec.initial?.text;
  return (
    <svg
      viewBox={component ? '-10 0 44 24' : `0 0 ${VIEW} ${VIEW}`}
      width={component ? 44 : VIEW}
      height={VIEW}
      fill="none"
      stroke="currentColor"
      strokeWidth={spec.stroke === 'bold' ? 2.4 : 1.3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {spec.rows && spec.rows !== 'table' ? (
        <g>
          {[5, 12, 19].map((y, i) => (
            <g key={y}>
              {spec.rows === 'number' ? (
                <text x="-5" y={y + 2.5} fontSize={7} stroke="none" fill="currentColor">
                  {i + 1}
                </text>
              ) : spec.rows === 'check' ? (
                <rect x="-6" y={y - 2} width="4" height="4" rx="1" />
              ) : (
                <circle cx="-4" cy={y} r={1.4} fill="currentColor" stroke="none" />
              )}
              <path d={`M3 ${y}h${i === 2 ? 16 : 24}`} />
            </g>
          ))}
        </g>
      ) : (
        <path
          fill={component && spec.stroke === 'none' ? 'currentColor' : 'none'}
          fillOpacity={0.2}
          d={outline.toString()}
          strokeDasharray={spec.dashed ? '3 2' : undefined}
        />
      )}
      {spec.rows === 'table' && <path d="M-7 10H31M-7 14H31M12 5V19" />}
      {hasDetails && (
        <path
          d={details.toString()}
          strokeWidth={1.3}
          strokeDasharray={spec.dashedDetails ? '2 2' : undefined}
        />
      )}
    </svg>
  );
}
