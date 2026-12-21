/** localStorage that never throws (private mode, sandboxed iframes). Falls back to memory. */
const memory = new Map<string, string>();

function ls(): Storage | null {
  try {
    const k = '__nm_probe__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return window.localStorage;
  } catch {
    return null;
  }
}
const backend = ls();

export const storage = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = backend ? backend.getItem(key) : memory.get(key) ?? null;
      return raw == null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown): void {
    const raw = JSON.stringify(value);
    try {
      if (backend) backend.setItem(key, raw);
      else memory.set(key, raw);
    } catch {
      memory.set(key, raw);
    }
  },
  remove(key: string): void {
    try {
      backend?.removeItem(key);
    } catch {
      /* ignore */
    }
    memory.delete(key);
  },
};
