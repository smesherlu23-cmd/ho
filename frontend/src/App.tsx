import { lazy, Suspense } from 'react';
import { AuthGate } from './auth/AuthGate';
import { parseRoute, useLocation } from './router';

const AccountPage = lazy(() =>
  import('./pages/AccountPage').then((m) => ({ default: m.AccountPage })),
);
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const LazyBoard = lazy(() => import('./pages/BoardPage').then((m) => ({ default: m.BoardPage })));
interface Entry {
  initialBoard?: typeof import('./pages/BoardPage').BoardPage;
}
const BoardsPage = lazy(() =>
  import('./pages/BoardsPage').then((m) => ({ default: m.BoardsPage })),
);
const JoinPage = lazy(() => import('./pages/JoinPage').then((m) => ({ default: m.JoinPage })));
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })),
);

export function App({ initialBoard }: Entry) {
  return (
    <AuthGate>
      <Suspense fallback={<main role="status">Загрузка…</main>}>
        <Pages initialBoard={initialBoard} />
      </Suspense>
    </AuthGate>
  );
}

function Pages({ initialBoard }: Entry) {
  const BoardPage = initialBoard ?? LazyBoard;
  const route = parseRoute(useLocation());
  switch (route.page) {
    case 'boards':
      return <BoardsPage view={route} />;
    case 'board':
      return <BoardPage key={route.boardId} boardId={route.boardId} threadId={route.threadId} />;
    case 'join':
      return <JoinPage key={route.token} token={route.token} />;
    case 'account':
      return <AccountPage />;
    case 'admin':
      return <AdminPage />;
    case 'not-found':
      return <NotFoundPage />;
  }
}
