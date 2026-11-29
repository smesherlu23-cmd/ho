import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useDocumentTitle } from './useDocumentTitle';

function Page({ title }: { title: string | null }) {
  useDocumentTitle(title);
  return null;
}

describe('useDocumentTitle', () => {
  it('names the tab after the page and restores the app name when it closes', () => {
    const { rerender, unmount } = render(<Page title="Схема сервисов" />);
    expect(document.title).toBe('Схема сервисов — Whatever');
    rerender(<Page title={null} />);
    expect(document.title).toBe('Whatever');
    rerender(<Page title="Доски" />);
    unmount();
    expect(document.title).toBe('Whatever');
  });
});
