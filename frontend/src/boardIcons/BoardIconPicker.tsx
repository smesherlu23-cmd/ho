import { useRef, useState } from 'react';
import { api, type BoardInfo, errorText } from '../api';
import controls from '../ui/controls.module.css';
import { useDismiss } from '../ui/useDismiss';
import { BoardIconTile, IconView } from './BoardIconTile';
import styles from './boardIcons.module.css';
import { PHOTO_TYPES, PhotoError, iconPhoto } from './photo';
import { DEFAULT_ICON_COLOR, ICON_COLORS, ICON_SYMBOLS, colorById } from './symbols';

const FAILED = 'Не удалось сменить значок. Проверьте связь с сервером.';

/** Имя файла фото на доске: его видно, если файлы доски скачают. */
const PHOTO_NAME = 'Значок доски.png';

/**
 * Значок доски в шапке. Тот, кто может править доску, меняет его здесь же: выбирает
 * символ и цвет плитки или загружает фото. Изменение сохраняется сразу.
 */
export function BoardIconPicker({
  board,
  editable,
  onChanged,
}: {
  board: BoardInfo;
  editable: boolean;
  onChanged: (board: BoardInfo) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useDismiss(root, open, () => {
    setOpen(false);
  });

  if (!editable) {
    return (
      <span className={styles.picker} title="Значок доски">
        <BoardIconTile board={board} size={28} />
      </span>
    );
  }
  return (
    <div className={styles.picker} ref={root}>
      <button
        type="button"
        className={styles.trigger}
        aria-label="Значок доски"
        aria-expanded={open}
        title="Сменить значок доски"
        onClick={() => setOpen(!open)}
      >
        <BoardIconTile board={board} size={28} />
      </button>
      {open && <IconChoices board={board} onChanged={onChanged} />}
    </div>
  );
}

function IconChoices({
  board,
  onChanged,
}: {
  board: BoardInfo;
  onChanged: (board: BoardInfo) => void;
}) {
  const { icon } = board;
  // Цвет, которым рисуются символы на выбор: у символа доски — его цвет.
  const [color, setColor] = useState(
    icon?.kind === 'symbol' ? colorById(icon.color).id : DEFAULT_ICON_COLOR.id,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const tile = colorById(color).color;

  const change = (save: () => Promise<BoardInfo>) => {
    setBusy(true);
    setError(null);
    save()
      .then(onChanged, (failure: unknown) => {
        setError(failure instanceof PhotoError ? failure.message : errorText(failure, FAILED));
      })
      .finally(() => {
        setBusy(false);
      });
  };

  const pickColor = (id: string) => {
    setColor(id);
    if (icon?.kind === 'symbol' && icon.color !== id) {
      change(() => api.setBoardIcon(board.id, { ...icon, color: id }));
    }
  };

  const uploadPhoto = (file: File) => {
    change(async () => {
      const photo = await iconPhoto(file);
      const uploaded = await api.uploadFile(board.id, photo, PHOTO_NAME);
      return api.setBoardIcon(board.id, { kind: 'photo', file_id: uploaded.id });
    });
  };

  return (
    <div className={styles.popover} role="dialog" aria-label="Значок доски" aria-busy={busy}>
      <p className={styles.heading}>Значок доски</p>
      <div className={styles.symbols} role="group" aria-label="Символ">
        {ICON_SYMBOLS.map((symbol) => (
          <button
            key={symbol.id}
            type="button"
            className={styles.choice}
            aria-label={symbol.name}
            title={symbol.name}
            aria-pressed={icon?.kind === 'symbol' && icon.symbol === symbol.id}
            disabled={busy}
            onClick={() => {
              change(() =>
                api.setBoardIcon(board.id, { kind: 'symbol', symbol: symbol.id, color }),
              );
            }}
          >
            <IconView look={{ kind: 'symbol', symbol, color: tile }} name={board.name} size={32} />
          </button>
        ))}
      </div>
      <div className={styles.colors} role="group" aria-label="Цвет плитки">
        {ICON_COLORS.map((option) => (
          <button
            key={option.id}
            type="button"
            className={styles.color}
            style={{ background: option.color }}
            aria-label={option.name}
            title={option.name}
            aria-pressed={color === option.id}
            disabled={busy}
            onClick={() => {
              pickColor(option.id);
            }}
          />
        ))}
      </div>
      <div className={styles.actions}>
        <button
          type="button"
          className={controls.secondary}
          disabled={busy}
          onClick={() => photoInput.current?.click()}
        >
          Загрузить фото…
        </button>
        {icon && (
          <button
            type="button"
            className={controls.ghost}
            disabled={busy}
            onClick={() => {
              change(() => api.setBoardIcon(board.id, null));
            }}
          >
            Убрать значок
          </button>
        )}
        <input
          ref={photoInput}
          type="file"
          accept={PHOTO_TYPES}
          hidden
          aria-label="Фото для значка"
          onChange={(e) => {
            const file = e.target.files?.[0];
            // Сброс, чтобы тот же файл можно было выбрать ещё раз.
            e.target.value = '';
            if (file) uploadPhoto(file);
          }}
        />
      </div>
      <p className={styles.hint}>
        Фото обрезается по центру до квадрата. Без значка видна первая буква названия.
      </p>
      {error && (
        <p className={`${controls.error} ${styles.error}`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
