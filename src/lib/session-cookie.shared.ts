export type SessionToken = { userId: string; version?: number };

export const SESSION_COOKIE_NAME = "session";
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export function decodeUnsignedToken(value?: string | null): SessionToken | null {
  if (!value) return null;
  const parts = value.split(".");
  const userId = parts[0];
  if (!userId) return null;
  const version = parts[1] ? Number(parts[1]) : undefined;
  return { userId, version };
}

