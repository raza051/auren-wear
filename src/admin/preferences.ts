import { useEffect, useState } from 'react';

export function readPreference<T>(key: string, initial: T): T {
  try {
    const value = localStorage.getItem('aw-admin:' + key);
    return value === null ? initial : JSON.parse(value) as T;
  } catch { return initial; }
}

export function usePreference<T>(key: string, initial: T) {
  const [value, setValue] = useState(() => readPreference(key, initial));
  useEffect(() => {
    try { localStorage.setItem('aw-admin:' + key, JSON.stringify(value)); } catch { /* Session state still works. */ }
  }, [key, value]);
  return [value, setValue] as const;
}

export function legacyTheme(): 'dark' | 'light' {
  try { return localStorage.getItem('aw-admin-theme') === 'light' ? 'light' : 'dark'; }
  catch { return 'dark'; }
}
