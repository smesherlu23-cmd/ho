import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { IconLook } from './icon';
import { useFavicon } from './useFavicon';

function Tab({ look }: { look: IconLook | null }) {
  useFavicon(look);
  return null;
}

const icons = () => [...document.head.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')];

describe('useFavicon', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows a drawn icon while the page is open', () => {
    const { rerender, unmount } = render(<Tab look={{ kind: 'letter', letter: 'С' }} />);
    expect(icons()).toHaveLength(1);
    expect(icons()[0]?.href).toMatch(/^data:image\/svg\+xml,/);
    rerender(<Tab look={{ kind: 'letter', letter: 'А' }} />);
    expect(icons()).toHaveLength(1);
    expect(decodeURIComponent(icons()[0]?.href ?? '')).toContain('>А</text>');
    unmount();
    expect(icons()).toEqual([]);
  });

  it('shows a copy of the photo and frees it when the page closes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(new Response('png', { headers: { 'Content-Type': 'image/png' } })),
      ),
    );
    const created = vi.fn(() => 'blob:photo');
    const revoked = vi.fn();
    // В jsdom нет адресов blob:, поэтому URL подменяется наследником с ними.
    vi.stubGlobal(
      'URL',
      class extends URL {
        static override createObjectURL = created;
        static override revokeObjectURL = revoked;
      },
    );
    const { unmount } = render(<Tab look={{ kind: 'photo', src: '/api/boards/b1/files/f1' }} />);
    await vi.waitFor(() => {
      expect(icons()[0]?.getAttribute('href')).toBe('blob:photo');
    });
    expect(vi.mocked(fetch)).toHaveBeenCalledWith('/api/boards/b1/files/f1', expect.anything());
    unmount();
    expect(icons()).toEqual([]);
    expect(revoked).toHaveBeenCalledWith('blob:photo');
  });

  it('leaves the tab alone without an icon', () => {
    render(<Tab look={null} />);
    expect(icons()).toEqual([]);
  });
});
