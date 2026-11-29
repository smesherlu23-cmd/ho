import { useEffect } from 'react';

/** Название приложения во вкладке браузера. */
const APP_NAME = 'Whatever';

/**
 * Заголовок вкладки браузера: «Схема сервисов — Whatever». По нему среди вкладок находят
 * нужную доску. Без title во вкладке просто название приложения.
 */
export function useDocumentTitle(title: string | null): void {
  useEffect(() => {
    document.title = title ? `${title} — ${APP_NAME}` : APP_NAME;
    return () => {
      document.title = APP_NAME;
    };
  }, [title]);
}
