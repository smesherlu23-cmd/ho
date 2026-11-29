import { type ReactNode, useEffect, useRef, useState } from 'react';
import controls from './controls.module.css';
import { Dialog } from './Dialog';
import styles from './Dialog.module.css';

/**
 * Подтверждение необратимого действия, например удаления доски. По умолчанию в фокусе
 * «Отмена»: случайный Enter ничего не удалит. Пока действие выполняется, кнопки недоступны;
 * если оно не удалось, окно остаётся открытым с текстом ошибки failure, и можно повторить.
 * Закрывать окно после успеха — дело onConfirm: обычно родитель просто перестаёт его показывать.
 */
export function ConfirmDialog({
  title,
  children,
  action,
  failure,
  onConfirm,
  onClose,
}: {
  title: string;
  children: ReactNode;
  /** Надпись на кнопке действия: «Удалить доску». */
  action: string;
  /** Что показать, если onConfirm не удался. */
  failure: string;
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  // Эффект окна (showModal) уже выполнился: эффекты вложенных компонентов идут раньше.
  // Иначе браузер поставил бы фокус на первую кнопку окна — крестик.
  useEffect(() => {
    cancel.current?.focus();
  }, []);
  const confirm = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onConfirm();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };
  return (
    <Dialog title={title} size="small" onClose={onClose}>
      {children}
      {failed && (
        <p className={controls.error} role="alert">
          {failure}
        </p>
      )}
      <div className={styles.actions}>
        <button
          ref={cancel}
          type="button"
          className={controls.secondary}
          disabled={busy}
          onClick={onClose}
        >
          Отмена
        </button>
        <button
          type="button"
          className={controls.danger}
          disabled={busy}
          onClick={() => void confirm()}
        >
          {action}
        </button>
      </div>
    </Dialog>
  );
}
