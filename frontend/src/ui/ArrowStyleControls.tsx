import type { ArrowStyle } from '../model/types';
import { HeadPicker, RoutePicker, StrokeStylePicker } from './StyleControls';

/**
 * Вид новых стрелок и линий на панели инструментов: ход линии, наконечники и начертание.
 * У простой линии наконечников нет, и их выбора тоже.
 */
export function ArrowStyleControls({
  style,
  heads,
  onChange,
}: {
  style: ArrowStyle;
  /** Показывать ли выбор наконечников. */
  heads: boolean;
  onChange: (patch: Partial<ArrowStyle>) => void;
}) {
  return (
    <>
      <RoutePicker value={style.route} onChange={(route) => onChange({ route })} />
      {heads && (
        <>
          <HeadPicker
            side="start"
            value={style.startHead}
            onChange={(startHead) => onChange({ startHead })}
          />
          <HeadPicker
            side="end"
            value={style.endHead}
            onChange={(endHead) => onChange({ endHead })}
          />
        </>
      )}
      <StrokeStylePicker
        value={style.strokeStyle}
        onChange={(strokeStyle) => onChange({ strokeStyle })}
      />
    </>
  );
}
