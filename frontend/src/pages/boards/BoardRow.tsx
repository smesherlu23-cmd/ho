import type { ReactNode } from 'react';
import { type Access, api, type BoardInfo } from '../../api';
import { BoardIconTile } from '../../boardIcons/BoardIconTile';
import { ConfirmDialog } from '../../ui/ConfirmDialog';
import controls from '../../ui/controls.module.css';
import { Link } from '../../ui/Link';
import styles from '../pages.module.css';

const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

export const ACCESS_TEXT: Record<Access, string> = {
  view: 'просмотр',
  edit: 'редактирование',
  manage: 'управление',
};

/** Строка списка досок: значок и название со ссылкой, подробности под ним и действия справа. */
export function BoardRow({
  board,
  details = [],
  children,
}: {
  board: BoardInfo;
  details?: string[];
  children?: ReactNode;
}) {
  const meta = [...details, `изменена ${dateFormat.format(new Date(board.updated_at))}`];
  return (
    <li>
      <Link to={`/b/${board.id}`}>
        <BoardIconTile board={board} size={32} />
        <span className={styles.boardText}>
          <span className={styles.boardName}>{board.name}</span>
          <span className={controls.muted}>{meta.join(' · ')}</span>
        </span>
      </Link>
      {children}
    </li>
  );
}

/**
 * Подтверждение удаления доски или шаблона. Доска удаляется на сервере вместе с файлами,
 * обсуждениями и версиями, поэтому окно называет её и предупреждает, что вернуть её нельзя.
 */
export function DeleteBoardDialog({
  board,
  onDeleted,
  onClose,
}: {
  board: BoardInfo;
  onDeleted: (board: BoardInfo) => void;
  onClose: () => void;
}) {
  const template = board.is_template;
  return (
    <ConfirmDialog
      title={template ? 'Удалить шаблон?' : 'Удалить доску?'}
      action={template ? 'Удалить шаблон' : 'Удалить доску'}
      failure={`Не удалось удалить ${template ? 'шаблон' : 'доску'}. Проверьте связь с сервером.`}
      onConfirm={async () => {
        await api.deleteBoard(board.id);
        onDeleted(board);
      }}
      onClose={onClose}
    >
      <p>
        {template ? 'Шаблон' : 'Доска'} <strong>«{board.name}»</strong>{' '}
        {template
          ? 'исчезнет из списка шаблонов компании. Доски, созданные по нему, останутся.'
          : 'удалится вместе со страницами, файлами, обсуждениями и историей версий у всех участников.'}
      </p>
      <p className={controls.muted}>Это действие нельзя отменить.</p>
    </ConfirmDialog>
  );
}
