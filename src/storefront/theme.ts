export type StoreTheme = 'dark' | 'light';

const storageKey = 'aw-storefront-theme';

export function readStoreTheme(): StoreTheme {
  try { return localStorage.getItem(storageKey) === 'light' ? 'light' : 'dark'; }
  catch { return 'dark'; }
}

export function applyStoreTheme(theme: StoreTheme) {
  document.documentElement.dataset.storeTheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f7f6f2' : '#080808');
}

export function saveStoreTheme(theme: StoreTheme) {
  applyStoreTheme(theme);
  try { localStorage.setItem(storageKey, theme); }
  catch { /* The current tab can still switch themes. */ }
}
