export type SessionToken = { userId: string };

export const SESSION_COOKIE_NAME = "session";
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export function decodeUnsignedToken(value?: string | null): SessionToken | null {
  if (!value) return null;
  const [userId] = value.split(".");
  if (!userId) return null;
  return { userId };
}
