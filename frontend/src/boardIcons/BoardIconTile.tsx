import { useState } from 'react';
import type { BoardInfo } from '../api';
import {
  type IconLook,
  SYMBOL_INSET,
  SYMBOL_STROKE,
  TILE,
  TILE_RADIUS,
  iconLetter,
  iconLook,
} from './icon';
import styles from './boardIcons.module.css';

/** Значок доски: плитка с символом, фото или первая буква названия. Только для глаз. */
export function BoardIconTile({
  board,
  size,
}: {
  board: Pick<BoardInfo, 'id' | 'name' | 'icon'>;
  size: number;
}) {
  return <IconView look={iconLook(board)} name={board.name} size={size} />;
}

/** Значок по его виду. name — название доски: по нему буква, если фото не загрузилось. */
export function IconView({ look, name, size }: { look: IconLook; name: string; size: number }) {
  const [failed, setFailed] = useState<string | null>(null);
  const shown: IconLook =
    look.kind === 'photo' && failed === look.src
      ? { kind: 'letter', letter: iconLetter(name) }
      : look;

  if (shown.kind === 'photo') {
    return (
      <img
        className={styles.photo}
        src={shown.src}
        width={size}
        height={size}
        alt=""
        draggable={false}
        onError={() => setFailed(shown.src)}
      />
    );
  }
  return (
    <svg
      className={styles.tile}
      viewBox={`0 0 ${TILE} ${TILE}`}
      width={size}
      height={size}
      aria-hidden="true"
    >
      {shown.kind === 'symbol' ? (
        <>
          <rect width={TILE} height={TILE} rx={TILE_RADIUS} fill={shown.color} />
          <g
            transform={`translate(${SYMBOL_INSET} ${SYMBOL_INSET})`}
            fill="none"
            stroke="#fff"
            strokeWidth={SYMBOL_STROKE}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {shown.symbol.paths.map((d) => (
              <path key={d} d={d} />
            ))}
          </g>
        </>
      ) : (
        <>
          <rect className={styles.letterBg} width={TILE} height={TILE} rx={TILE_RADIUS} />
          <text className={styles.letter} x={TILE / 2} y={22} textAnchor="middle">
            {shown.letter}
          </text>
        </>
      )}
    </svg>
  );
}
