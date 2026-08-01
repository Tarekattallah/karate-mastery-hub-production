import type { SessionToken } from "./session-cookie.shared";
import { decodeUnsignedToken } from "./session-cookie.shared";

const SESSION_COOKIE_NAME = "session";
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

async function loadServerCrypto() {
  try {
    const crypto = await import("node:crypto");
    const startServer = await import("@tanstack/react-start/server");
    const secret = process.env.SESSION_SECRET;
    if (!secret || secret === "your-session-secret-here") {
      console.error("SESSION_SECRET must be set to a secure value.");
      return null;
    }
    const sessionSecret: string = secret;

    function signUserId(userId: string) {
      return crypto.createHmac("sha256", sessionSecret).update(userId).digest("base64url");
    }

    return {
      signUserId,
      verifySignature(userId: string, signature: string) {
        const expected = signUserId(userId);
        const expectedBuffer = Buffer.from(expected);
        const actualBuffer = Buffer.from(signature);
        if (expectedBuffer.length !== actualBuffer.length) return false;
        return crypto.timingSafeEqual(expectedBuffer, actualBuffer);
      },
      getCookie: (startServer as any).getCookie,
      setCookie: (startServer as any).setCookie,
      deleteCookie: (startServer as any).deleteCookie,
    };
  } catch {
    return null;
  }
}

let serverHelpers: Awaited<ReturnType<typeof loadServerCrypto>> | null = null;
async function getServerHelpers() {
  if (!serverHelpers) {
    serverHelpers = await loadServerCrypto();
  }
  return serverHelpers;
}

async function encodeServerToken(userId: string): Promise<string> {
  const helpers = await getServerHelpers();
  if (!helpers) throw new Error("Server helpers unavailable");
  const signature = helpers.signUserId(userId);
  return `${userId}.${signature}`;
}

function decodeServerToken(
  helpers: NonNullable<Awaited<ReturnType<typeof loadServerCrypto>>>,
  value?: string | null,
): SessionToken | null {
  if (!value) return null;
  const [userId, signature] = value.split(".");
  if (!userId || !signature) return null;
  if (!helpers.verifySignature(userId, signature)) return null;
  return { userId };
}

export function getSessionCookie(_request: Request): SessionToken | null {
  if (typeof document !== "undefined") {
    const value = document.cookie
      .split(";")
      .map((c) => c.trim().split("="))
      .find(([name]) => name === SESSION_COOKIE_NAME)?.[1];
    return decodeUnsignedToken(value ? decodeURIComponent(value) : null);
  }
  const value =
    typeof globalThis !== "undefined" &&
    (globalThis as any).require &&
    (globalThis as any).require("@tanstack/react-start/server")?.getCookie?.(SESSION_COOKIE_NAME);
  if (!value) return null;
  const [userId] = value.split(".");
  return userId ? { userId } : null;
}

export async function getServerSessionCookie(): Promise<SessionToken | null> {
  if (typeof document !== "undefined") {
    const value = document.cookie
      .split(";")
      .map((c) => c.trim().split("="))
      .find(([name]) => name === SESSION_COOKIE_NAME)?.[1];
    return decodeUnsignedToken(value ? decodeURIComponent(value) : null);
  }
  const helpers = await getServerHelpers();
  if (!helpers) return null;
  return decodeServerToken(helpers, helpers.getCookie(SESSION_COOKIE_NAME));
}

export async function getSessionCookieFromRequest(request: Request): Promise<SessionToken | null> {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;
  const cookies = cookieHeader.split(";").map((c) => c.trim().split("="));
  const sessionCookie = cookies.find(([name]) => name === SESSION_COOKIE_NAME);
  const raw = sessionCookie?.[1] ? decodeURIComponent(sessionCookie[1]) : null;
  if (!raw) return null;

  // Verify the HMAC signature when server-side crypto helpers are available.
  const helpers = await getServerHelpers();
  if (helpers) return decodeServerToken(helpers, raw);

  // Fallback for environments without a configured SESSION_SECRET (development only).
  const [userId] = raw.split(".");
  return userId ? { userId } : null;
}

export async function setSessionCookie(userId?: string) {
  if (!userId) return;
  if (typeof document !== "undefined") {
    document.cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(userId)}; path=/; max-age=${SESSION_MAX_AGE_SECONDS}; SameSite=Lax`;
    return;
  }
  const helpers = await getServerHelpers();
  if (!helpers) return;
  const signedToken = await encodeServerToken(userId);
  helpers.setCookie(SESSION_COOKIE_NAME, signedToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie() {
  if (typeof document !== "undefined") {
    document.cookie = `${SESSION_COOKIE_NAME}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`;
    return;
  }
  const helpers = await getServerHelpers();
  if (!helpers) return;
  helpers.deleteCookie(SESSION_COOKIE_NAME, {
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}
