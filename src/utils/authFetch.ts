let activeToken: string | null = null;

/** Keep the authenticated token in memory only; it is discarded on reload or sign-out. */
export function setActiveAuthToken(token: string | null): void {
  activeToken = token;
}

export function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (activeToken) headers.set('Authorization', `Bearer ${activeToken}`);
  return fetch(input, { ...init, headers });
}
