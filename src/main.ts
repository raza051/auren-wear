import { applyStoreTheme, readStoreTheme } from './storefront/theme';

if (/^\/admin(?:\/|$)/.test(location.pathname)) {
  document.title='Store operations — AUREN WEAR';
  const robots=document.createElement('meta');
  robots.name='robots';
  robots.content='noindex,nofollow';
  document.head.append(robots);
  void import('./admin/main');
} else {
  applyStoreTheme(readStoreTheme());
  void import('./storefront/main');
}
