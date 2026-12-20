import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { parseRoute } from './router';
import { App } from './App';
import { initTheme } from './ui/theme';
import '@fontsource-variable/inter/wght.css';
import './ui/theme.css';

initTheme();
// Отказ дополнительного модуля не должен мешать работе с локальной доской.
void import('./performance').then(({ observeVitals }) => observeVitals()).catch(() => undefined);

const root = document.getElementById('root');
if (!root) throw new Error('В index.html нет элемента #root');

const app = createRoot(root);
function render(initialBoard?: typeof import('./pages/BoardPage').BoardPage) {
  app.render(
    <StrictMode>
      <App initialBoard={initialBoard} />
    </StrictMode>,
  );
}

// При переходе по прямой ссылке модули уже запрошены из board.html.
// Сразу монтируем редактор за AuthGate без повторного ожидания Suspense.
if (parseRoute(window.location.pathname).page === 'board') {
  void import('./pages/BoardPage').then(
    ({ BoardPage }) => render(BoardPage),
    () => render(),
  );
} else render();
