import { clearUserBoardCache } from './clearUserBoardCache';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, api, onSignedOut, type User } from '../api';
import { storageKeys } from '../config';
import { NotificationsContext } from '../notifications/context';
import { NotificationStore } from '../notifications/store';
import { LoginPage } from '../pages/LoginPage';
import { navigate } from '../router';
import { type Auth, AuthContext } from './context';
import { forgetUser, rememberUser, rememberedUser } from './rememberedUser';

type State =
  | { status: 'checking' }
  | { status: 'signed-out'; notice: string | null }
  | { status: 'signed-in'; user: User };

const SESSION_ENDED = 'Сессия завершилась. Войдите снова.';
const SERVER_UNREACHABLE = 'Сервер недоступен. Проверьте связь и попробуйте войти.';

/**
 * Показывает страницу входа, пока пользователь не вошёл, а после входа — приложение.
 * Возвращает на страницу входа, когда сервер сообщает, что сессии больше нет.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'checking' });
  const activeUser = useRef<string | null>(null);

  const signIn = useCallback((user: User) => {
    rememberUser(user);
    activeUser.current = user.id;
    setState({ status: 'signed-in', user });
  }, []);

  const signOut = useCallback((notice: string | null = null) => {
    if (rememberedUser()?.id === activeUser.current) forgetUser();
    activeUser.current = null;
    setState({ status: 'signed-out', notice });
  }, []);

  useEffect(() => {
    let cancelled = false;
    const initialUser = rememberedUser();
    api.me().then(
      (user) => {
        if (!cancelled) signIn(user);
      },
      (error: unknown) => {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 401) {
          if (rememberedUser()?.id === initialUser?.id) forgetUser();
          signOut();
          return;
        }
        // Без связи с сервером работаем от имени последнего вошедшего: доски откроются
        // из локальной копии, а истёкшую сессию сервер отвергнет при подключении.
        const remembered = rememberedUser();
        if (remembered) signIn(remembered);
        else setState({ status: 'signed-out', notice: SERVER_UNREACHABLE });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [signIn, signOut]);

  useEffect(
    () =>
      onSignedOut(() => {
        if (activeUser.current) signOut(SESSION_ENDED);
      }),
    [signOut],
  );

  useEffect(() => {
    const syncAccount = (event: StorageEvent) => {
      if (
        event.storageArea !== localStorage ||
        (event.key !== storageKeys.user && event.key !== null)
      )
        return;
      if (activeUser.current && rememberedUser()?.id !== activeUser.current) signOut(SESSION_ENDED);
    };
    window.addEventListener('storage', syncAccount);
    return () => window.removeEventListener('storage', syncAccount);
  }, [signOut]);

  if (state.status === 'checking') return null;
  if (state.status === 'signed-out') {
    return <LoginPage notice={state.notice} onSignedIn={signIn} />;
  }
  return (
    <SignedIn key={state.user.id} user={state.user} onUpdate={signIn} onSignOut={signOut}>
      {children}
    </SignedIn>
  );
}

function SignedIn({
  user,
  onUpdate,
  onSignOut,
  children,
}: {
  user: User;
  onUpdate: (user: User) => void;
  onSignOut: () => void;
  children: ReactNode;
}) {
  const auth = useMemo<Auth>(
    () => ({
      user,
      logOut: async () => {
        await api.logOut();
        onSignOut();
        navigate('/');
        void clearUserBoardCache(user.id).catch(() => undefined);
      },
      updateUser: onUpdate,
    }),
    [user, onUpdate, onSignOut],
  );
  // Уведомления спрашиваются, пока пользователь вошёл, и забываются при выходе.
  const [notifications] = useState(() => new NotificationStore());
  useEffect(() => notifications.start(), [notifications]);
  return (
    <AuthContext value={auth}>
      <NotificationsContext value={notifications}>{children}</NotificationsContext>
    </AuthContext>
  );
}
