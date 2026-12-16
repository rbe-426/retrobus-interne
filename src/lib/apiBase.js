export const CONFIGURED_API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

// Production /api requests use the Railway rewrite declared in vercel.json.
export const API_BASE = import.meta.env.PROD ? '' : CONFIGURED_API_BASE;

export function resolveApiUrl(url) {
  if (!/^https?:\/\//i.test(url)) return `${API_BASE}${url.startsWith('/') ? url : `/${url}`}`;
  const target = new URL(url);
  if (import.meta.env.PROD && CONFIGURED_API_BASE) {
    const configured = new URL(CONFIGURED_API_BASE, window.location.origin);
    if (target.origin === configured.origin && target.pathname.startsWith('/api/')) {
      return `${target.pathname}${target.search}${target.hash}`;
    }
  }
  return url;
}
