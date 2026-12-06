import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BoardInfo } from './api';
import { App } from './App';
import { Editor } from './editor/Editor';
import { BoardFiles } from './files/boardFiles';
import { BoardView } from './pages/BoardView';
import { MEMBER } from './testing/auth';
import { stubServer } from './testing/server';

const BOARD: BoardInfo = {
  id: '1',
  name: 'Схема сервисов',
  owner: { id: MEMBER.id, login: MEMBER.login, name: MEMBER.name },
  folder_id: null,
  access: 'manage',
  is_template: false,
  icon: null,
  created_at: '2026-11-20',
  updated_at: '2026-11-20',
};

describe('App', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.pushState(null, '', '/');
  });

  it('lists boards for the logged-in user', async () => {
    stubServer((_method, path) => {
      if (path === '/auth/me') return Response.json(MEMBER);
      return Response.json(path === '/boards' ? [BOARD] : []);
    });
    render(<App />);
    expect(await screen.findByText('Схема сервисов')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Иван Петров' })).toBeTruthy();
  });

  it.each([
    ['/account', 'Учётная запись'],
    ['/admin', 'Раздел доступен только администраторам.'],
    ['/nowhere', 'Такой страницы нет.'],
  ])('opens %s', async (path, text) => {
    window.history.pushState(null, '', path);
    stubServer(() => Response.json(MEMBER));
    render(<App />);
    expect(await screen.findByText(text)).toBeTruthy();
  });

  it('switches the active tool on a board', () => {
    render(
      <BoardView
        userId="user-1"
        editor={new Editor()}
        files={new BoardFiles('b1')}
        header={null}
      />,
    );
    const rectangle = screen.getByRole('button', { name: 'Прямоугольник' });
    fireEvent.click(rectangle);
    expect(rectangle.getAttribute('aria-pressed')).toBe('true');
    expect(rectangle.getAttribute('title')).toBe('Прямоугольник (R)');
  });

  it('offers the arrow line kind while the arrow tool is active', () => {
    const editor = new Editor();
    render(
      <BoardView userId="user-1" editor={editor} files={new BoardFiles('b1')} header={null} />,
    );
    expect(screen.queryByRole('group', { name: 'Линия стрелки' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Стрелка' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ломаная' }));
    expect(editor.arrowStyle.route).toBe('elbow');
    expect(screen.getByRole('button', { name: 'Ломаная' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });
});
