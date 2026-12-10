const TOKEN_KEY = 'ca_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: string[]) {
    super(message);
  }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const t = tokenStore.get();
  if (t) headers.Authorization = `Bearer ${t}`;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api${path}`, { method: opts.method ?? 'GET', headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && t && !path.startsWith('/auth/login')) {
    tokenStore.clear();
    window.location.href = '/login';
  }
  if (!res.ok) throw new ApiError(res.status, data.error ?? `So\'rov bajarilmadi (${res.status})`, data.details);
  return data as T;
}

export const errMsg = (e: unknown) => (e instanceof ApiError ? (e.details?.length ? `${e.message}: ${e.details.join(', ')}` : e.message) : 'Nimadir noto\'g\'ri ketdi');
