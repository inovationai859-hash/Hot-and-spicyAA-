export interface SafeJsonResult<T = any> {
  ok: boolean;
  available: boolean;
  status: number;
  data?: T;
  error?: string;
}

/**
 * Safely reads a Response body via res.text() and parses JSON.
 * Returns {} when the body is empty, HTML, or malformed JSON instead of throwing
 * "Unexpected end of JSON input" or "Unexpected token '<'".
 */
export async function parseJsonSafe<T = Record<string, any>>(res: Response): Promise<T> {
  try {
    const text = await res.text();
    const trimmed = text.trim();
    if (!trimmed || trimmed.startsWith('<')) {
      return {} as T;
    }
    const parsed = JSON.parse(trimmed);
    return (parsed && typeof parsed === 'object' ? parsed : {}) as T;
  } catch {
    return {} as T;
  }
}

/**
 * Fetches an endpoint and verifies the response is genuine JSON before parsing.
 * On static hosts (e.g., Netlify SPA rewrites returning index.html on /api/*),
 * returns { available: false, ok: false } instead of crashing on HTML or empty bodies.
 */
export async function safeFetchJson<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<SafeJsonResult<T>> {
  try {
    const res = await fetch(input, init);
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const isJsonContent = contentType.includes('application/json') || contentType.includes('+json');

    if (!isJsonContent) {
      return {
        ok: false,
        available: false,
        status: res.status,
      };
    }

    const rawText = await res.text();
    const trimmed = rawText.trim();
    if (!trimmed || trimmed.startsWith('<')) {
      return {
        ok: false,
        available: false,
        status: res.status,
      };
    }

    let data: (T & { error?: string }) | undefined;
    try {
      const parsed = JSON.parse(trimmed);
      data = (parsed && typeof parsed === 'object' ? parsed : {}) as T & { error?: string };
    } catch {
      return {
        ok: false,
        available: false,
        status: res.status,
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        available: true,
        status: res.status,
        data,
        error: typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`,
      };
    }

    return {
      ok: true,
      available: true,
      status: res.status,
      data,
    };
  } catch (err) {
    return {
      ok: false,
      available: false,
      status: 0,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}
