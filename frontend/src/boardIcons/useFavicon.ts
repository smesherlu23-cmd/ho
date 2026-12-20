import { useEffect } from 'react';
import { type IconLook, faviconUrl } from './icon';

/**
 * Значок вкладки браузера, пока страница открыта. Символ и букву вкладка получает
 * готовым SVG, а фото — копией файла, загруженной вместе с входом: так оно не зависит
 * от того, отправляет ли браузер при загрузке значка вкладки данные входа.
 */
export function useFavicon(look: IconLook | null): void {
  const photo = look?.kind === 'photo' ? look.src : null;
  const drawn = look && look.kind !== 'photo' ? faviconUrl(look) : null;

  useEffect(() => {
    if (photo === null && drawn === null) return;
    const fallback = document.head.querySelector<HTMLLinkElement>('link[rel="icon"]');
    const link = document.createElement('link');
    const show = () => {
      if (fallback) fallback.replaceWith(link);
      else document.head.append(link);
    };
    link.rel = 'icon';
    const loading = new AbortController();
    let copy: string | null = null;
    if (drawn !== null) {
      link.href = drawn;
      show();
    } else if (photo !== null) {
      fetch(photo, { signal: loading.signal })
        .then((response) => (response.ok ? response.blob() : null))
        .then((blob) => {
          if (!blob || loading.signal.aborted) return;
          copy = URL.createObjectURL(blob);
          link.href = copy;
          show();
        })
        .catch(() => {
          // Фото не загрузилось: вкладка остаётся со значком браузера.
        });
    }
    return () => {
      loading.abort();
      if (fallback) link.replaceWith(fallback);
      else link.remove();
      if (copy !== null) URL.revokeObjectURL(copy);
    };
  }, [photo, drawn]);
}
