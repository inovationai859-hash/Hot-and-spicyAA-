type AdminSessionListener = (token: string | null) => void;

let currentAdminToken: string | null = null;
const listeners = new Set<AdminSessionListener>();

export function getAdminSessionToken(): string | null {
  return currentAdminToken;
}

export function setAdminSessionToken(token: string | null): void {
  const next = typeof token === 'string' && token.trim() ? token.trim() : null;
  if (currentAdminToken === next) return;
  currentAdminToken = next;
  for (const listener of listeners) {
    try {
      listener(currentAdminToken);
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function clearAdminSessionToken(): void {
  setAdminSessionToken(null);
}

export function subscribeAdminSession(listener: AdminSessionListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
