import { ApiError, type RequestOptions, type Transport } from './transport';
import { campaign, defaults } from '../shared/contracts';
import { storeMode } from './store-mode';

export { ApiError };
let configured: Transport | undefined;

export function configureTransport(transport: Transport) {
  configured = transport;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const transport = configured ?? (storeMode === 'firebase'
    ? (await import('./firebase-store')).firebaseTransport
    : storeMode === 'demo'
      ? (await import('./demo')).demoTransport
      : unavailable);
  return await transport(path, options) as T;
}

const unavailable: Transport = async (path, options) => {
  const route = path.split('?')[0];
  if (!options.method || options.method === 'GET') {
    if (route === '/settings') return defaults;
    if (route === '/content') return campaign;
    if (route === '/payments') return { cod:false,stripe:false,configured:false };
    if (route === '/auth/me') throw new ApiError(401,'Sign in to continue.');
    if (['/products','/search'].includes(route)) return { items:[],total:0,page:1,limit:24 };
    if (route === '/facets') return { colors:[],fits:[],fabrics:[] };
    if (route === '/reviews') return { rows:[],total:0,average:0 };
    if (['/cart','/wishlist','/wishlist/products','/collections','/categories'].includes(route)) return [];
  }
  throw new ApiError(503,'This store service is unavailable until Firebase is configured.');
};

export function createRestTransport(base = '/api/v1', headers?: RequestInit['headers']): Transport {
  return async (path, options) => {
    const requestHeaders = new Headers(headers);
    if (options.body !== undefined) requestHeaders.set('Content-Type', 'application/json');
    const result = await fetch(base + path, {
      method: options.method ?? 'GET',
      credentials: 'same-origin',
      headers: requestHeaders,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
    const payload = await result.json().catch(() => undefined);
    if (!result.ok || !payload) throw new ApiError(result.status, payload?.error?.message ?? 'The store service is unavailable.');
    return payload.data;
  };
}

export const post = <T,>(path: string, body?: unknown) => api<T>(path, { method: 'POST', body });
export const patch = <T,>(path: string, body: unknown) => api<T>(path, { method: 'PATCH', body });
export const remove = <T,>(path: string) => api<T>(path, { method: 'DELETE' });
