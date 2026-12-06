import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type BoardIcon, type BoardInfo, fileUrl } from '../api';
import { failure, stubServer } from '../testing/server';
import { BoardIconPicker } from './BoardIconPicker';
import { PhotoError, iconPhoto } from './photo';

vi.mock('./photo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./photo')>()),
  iconPhoto: vi.fn(),
}));

const BOARD: BoardInfo = {
  id: 'b1',
  name: 'Схема сервисов',
  owner: null,
  folder_id: null,
  access: 'edit',
  is_template: false,
  icon: null,
  created_at: '2026-11-20T10:00:00Z',
  updated_at: '2026-11-20T10:00:00Z',
};

function Harness({
  icon = null,
  editable = true,
}: {
  icon?: BoardIcon | null;
  editable?: boolean;
}) {
  const [board, setBoard] = useState<BoardInfo>({ ...BOARD, icon });
  return <BoardIconPicker board={board} editable={editable} onChanged={setBoard} />;
}

/** Сервер, который принимает файлы и значки. Возвращает запросы, которые к нему пришли. */
function serve() {
  const requests: { method: string; path: string; body: unknown }[] = [];
  stubServer((method, path, body) => {
    requests.push({ method, path, body });
    if (method === 'POST' && path === '/boards/b1/files') {
      return Response.json({
        id: 'f9',
        name: 'Значок доски.png',
        content_type: 'image/png',
        size: 900,
      });
    }
    if (method === 'PATCH' && path === '/boards/b1') {
      const { icon } = body as { icon: BoardIcon | null };
      return Response.json({ ...BOARD, icon });
    }
    return failure(500, `unexpected ${method} ${path}`);
  });
  return requests;
}

const open = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Значок доски' }));
  return screen.getByRole('dialog', { name: 'Значок доски' });
};

const pressed = (group: HTMLElement) =>
  within(group)
    .getAllByRole('button')
    .filter((button) => button.getAttribute('aria-pressed') === 'true')
    .map((button) => button.getAttribute('aria-label'));

describe('BoardIconPicker', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(iconPhoto).mockReset();
  });

  it('shows the first letter to a viewer and does not offer to change it', () => {
    const { container } = render(<Harness editable={false} />);
    expect(screen.queryByRole('button', { name: 'Значок доски' })).toBeNull();
    expect(container.querySelector('text')?.textContent).toBe('С');
  });

  it('makes a symbol the icon in the chosen colour', async () => {
    const requests = serve();
    render(<Harness />);
    const dialog = open();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Синий' }));
    // Без символа цвет только меняет плитки на выбор: сохранять пока нечего.
    expect(requests).toEqual([]);
    fireEvent.click(within(dialog).getByRole('button', { name: 'База данных' }));
    await screen.findByRole('button', { name: 'Убрать значок' });
    expect(requests).toEqual([
      {
        method: 'PATCH',
        path: '/boards/b1',
        body: { icon: { kind: 'symbol', symbol: 'database', color: 'blue' } },
      },
    ]);
    expect(pressed(within(dialog).getByRole('group', { name: 'Символ' }))).toEqual(['База данных']);
  });

  it('repaints the symbol when the colour changes', async () => {
    const requests = serve();
    render(<Harness icon={{ kind: 'symbol', symbol: 'cloud', color: 'blue' }} />);
    const colors = within(open()).getByRole('group', { name: 'Цвет плитки' });
    expect(pressed(colors)).toEqual(['Синий']);
    fireEvent.click(within(colors).getByRole('button', { name: 'Зелёный' }));
    await vi.waitFor(() => {
      expect(requests).toHaveLength(1);
    });
    expect(requests[0]?.body).toEqual({
      icon: { kind: 'symbol', symbol: 'cloud', color: 'green' },
    });
    expect(pressed(colors)).toEqual(['Зелёный']);
  });

  it('removes the icon', async () => {
    const requests = serve();
    render(<Harness icon={{ kind: 'symbol', symbol: 'cloud', color: 'blue' }} />);
    fireEvent.click(within(open()).getByRole('button', { name: 'Убрать значок' }));
    await vi.waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Убрать значок' })).toBeNull();
    });
    expect(requests[0]?.body).toEqual({ icon: null });
  });

  it('uploads a square of the photo and makes it the icon', async () => {
    const requests = serve();
    const square = new Blob(['png'], { type: 'image/png' });
    vi.mocked(iconPhoto).mockResolvedValue(square);
    const { container } = render(<Harness />);
    const dialog = open();
    const photo = new File(['jpeg'], 'команда.jpg', { type: 'image/jpeg' });
    fireEvent.change(within(dialog).getByLabelText('Фото для значка'), {
      target: { files: [photo] },
    });
    await vi.waitFor(() => {
      expect(container.querySelector('img')?.getAttribute('src')).toBe(fileUrl('b1', 'f9'));
    });
    expect(vi.mocked(iconPhoto)).toHaveBeenCalledWith(photo);
    expect(requests.map(({ method, path }) => `${method} ${path}`)).toEqual([
      'POST /boards/b1/files',
      'PATCH /boards/b1',
    ]);
    expect(requests[1]?.body).toEqual({ icon: { kind: 'photo', file_id: 'f9' } });
  });

  it('explains a photo that could not be opened or saved', async () => {
    const requests = serve();
    vi.mocked(iconPhoto).mockRejectedValueOnce(new PhotoError('Не удалось открыть картинку.'));
    render(<Harness />);
    const input = within(open()).getByLabelText('Фото для значка');
    fireEvent.change(input, { target: { files: [new File(['?'], 'x.heic')] } });
    expect((await screen.findByRole('alert')).textContent).toBe('Не удалось открыть картинку.');
    expect(requests).toEqual([]);

    stubServer(() => failure(422, 'Картинка для значка должна быть не больше 512 КБ'));
    vi.mocked(iconPhoto).mockResolvedValueOnce(new Blob(['png']));
    fireEvent.change(input, { target: { files: [new File(['?'], 'big.png')] } });
    await vi.waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe(
        'Картинка для значка должна быть не больше 512 КБ',
      );
    });
  });

  it('closes on Escape', () => {
    render(<Harness />);
    open();
    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog', { name: 'Значок доски' })).toBeNull();
  });
});
