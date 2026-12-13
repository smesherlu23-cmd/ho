import { ToolIcon } from '../ui/ToolIcon';
import type { ReactNode } from 'react';
import { Link } from '../ui/Link';
import { NotificationBell } from '../ui/NotificationBell';
import { ThemeToggle } from '../ui/ThemeToggle';
import { UserMenu } from '../ui/UserMenu';
import styles from './pages.module.css';

/**
 * Шапка страниц: логотип, содержимое страницы, затем справа её действия, уведомления, тема
 * и меню пользователя.
 */
export function AppHeader({
  children,
  actions,
  workspace = false,
}: {
  children?: ReactNode;
  actions?: ReactNode;
  workspace?: boolean;
}) {
  return (
    <header className={styles.header} data-workspace={workspace}>
      <Link
        className={styles.logo}
        to="/"
        aria-label={workspace ? 'Whatever' : undefined}
        title="К списку досок"
      >
        {workspace ? (
          <>
            <ToolIcon name="back" />
            <span>Whatever</span>
          </>
        ) : (
          'Whatever'
        )}
      </Link>
      {children}
      <span className={styles.spacer} />
      {actions}
      {workspace && <span className={styles.separator} />}
      <NotificationBell />
      <ThemeToggle />
      <UserMenu compact={workspace} />
    </header>
  );
}
