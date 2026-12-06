import { useEffect, useState } from 'react';
import { storageKeys } from '../config';
import { customHex } from './palette';

function readColors(key: string): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(stored)) {
      const colors = stored.map(customHex).filter((color) => color !== null);
      return [...new Set(colors)];
    }
  } catch {
    // Повреждённая или недоступная локальная палитра открывается пустой.
  }
  return [];
}

export function useSavedColors(userId: string) {
  const key = storageKeys.savedColors(userId);
  const [colors, setColors] = useState(() => readColors(key));
  const [error, setError] = useState(false);

  useEffect(() => {
    const update = (event: StorageEvent) => {
      if (event.key === key || event.key === null) setColors(readColors(key));
    };
    window.addEventListener('storage', update);
    return () => window.removeEventListener('storage', update);
  }, [key]);

  const toggle = (color: string) => {
    const current = readColors(key);
    const next = current.includes(color)
      ? current.filter((saved) => saved !== color)
      : [...current, color];
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setColors(next);
      setError(false);
    } catch {
      setError(true);
    }
  };

  return { colors, toggle, error };
}
