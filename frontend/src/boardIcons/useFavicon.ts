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
    const link = document.createElement('link');
    link.rel = 'icon';
    const loading = new AbortController();
    let copy: string | null = null;
    if (drawn !== null) {
      link.href = drawn;
      document.head.append(link);
    } else if (photo !== null) {
      fetch(photo, { signal: loading.signal })
        .then((response) => (response.ok ? response.blob() : null))
        .then((blob) => {
          if (!blob || loading.signal.aborted) return;
          copy = URL.createObjectURL(blob);
          link.href = copy;
          document.head.append(link);
        })
        .catch(() => {
          // Фото не загрузилось: вкладка остаётся со значком браузера.
        });
    }
    return () => {
      loading.abort();
      link.remove();
      if (copy !== null) URL.revokeObjectURL(copy);
    };
  }, [photo, drawn]);
}
