import type { SessionToken } from "./session-cookie.shared";
import {
  decodeUnsignedToken,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
} from "./session-cookie.shared";

const OAUTH_STATE_COOKIE_NAME = "oauth_state";
const OAUTH_STATE_MAX_AGE_SECONDS = 10 * 60; // 10 minutes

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

    function signValue(value: string) {
      return crypto.createHmac("sha256", sessionSecret).update(value).digest("base64url");
    }

    return {
      signValue,
      verifySignature(value: string, signature: string) {
        const expected = signValue(value);
        const expectedBuffer = Buffer.from(expected);
        const actualBuffer = Buffer.from(signature);
        if (expectedBuffer.length !== actualBuffer.length) return false;
        return crypto.timingSafeEqual(expectedBuffer, actualBuffer);
      },
      getCookie: (
        startServer as unknown as {
          getCookie: (name: string) => string | undefined;
          setCookie: (name: string, value: string, opts: Record<string, unknown>) => void;
          deleteCookie: (name: string, opts: Record<string, unknown>) => void;
        }
      ).getCookie,
      setCookie: (
        startServer as unknown as {
          getCookie: (name: string) => string | undefined;
          setCookie: (name: string, value: string, opts: Record<string, unknown>) => void;
          deleteCookie: (name: string, opts: Record<string, unknown>) => void;
        }
      ).setCookie,
      deleteCookie: (
        startServer as unknown as {
          getCookie: (name: string) => string | undefined;
          setCookie: (name: string, value: string, opts: Record<string, unknown>) => void;
          deleteCookie: (name: string, opts: Record<string, unknown>) => void;
        }
      ).deleteCookie,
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

async function encodeServerToken(userId: string, version?: number): Promise<string> {
  const helpers = await getServerHelpers();
  if (!helpers) throw new Error("Server helpers unavailable");
  const value = version !== undefined && version > 0 ? `${userId}.${version}` : userId;
  const signature = helpers.signValue(value);
  return `${value}.${signature}`;
}

function decodeServerToken(
  helpers: NonNullable<Awaited<ReturnType<typeof loadServerCrypto>>>,
  value?: string | null,
): SessionToken | null {
  if (!value) return null;
  const parts = value.split(".");
  // New format: userId.version.signature (3 parts) OR userId.signature (2 parts for backward compat)
  if (parts.length === 3) {
    const [userId, version, signature] = parts;
    if (!userId || !signature) return null;
    const tokenValue = `${userId}.${version}`;
    if (!helpers.verifySignature(tokenValue, signature)) return null;
    const parsedVersion = Number(version);
    return { userId, version: Number.isFinite(parsedVersion) ? parsedVersion : 0 };
  }
  if (parts.length === 2) {
    const [userId, signature] = parts;
    if (!userId || !signature) return null;
    if (!helpers.verifySignature(userId, signature)) return null;
    // Backward compatible: existing tokens without a version are treated as version 0
    return { userId, version: 0 };
  }
  return null;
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
    (
      globalThis as unknown as {
        require?: (id: string) => { getCookie?: (name: string) => string | undefined };
      }
    )
      .require?.("@tanstack/react-start/server")
      ?.getCookie?.(SESSION_COOKIE_NAME);
  if (!value) return null;
  const [userId, version] = value.split(".");
  return { userId, version: version && !Number.isNaN(Number(version)) ? Number(version) : 0 };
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
  const [userId, version] = raw.split(".");
  return { userId, version: version && !Number.isNaN(Number(version)) ? Number(version) : 0 };
}

export async function setSessionCookie(userId: string, version?: number) {
  if (!userId) return;
  if (typeof document !== "undefined") {
    const value = version !== undefined && version > 0 ? `${userId}.${version}` : userId;
    document.cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(value)}; path=/; max-age=${SESSION_MAX_AGE_SECONDS}; SameSite=Lax`;
    return;
  }
  const helpers = await getServerHelpers();
  if (!helpers) return;
  const signedToken = await encodeServerToken(userId, version);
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

// ---------------------------------------------------------------------------
// OAuth state cookie helpers (CSRF protection for Google OAuth)
// ---------------------------------------------------------------------------

export async function setOAuthStateCookie(state: string) {
  if (!state) return;
  if (typeof document !== "undefined") {
    document.cookie = `${OAUTH_STATE_COOKIE_NAME}=${encodeURIComponent(state)}; path=/; max-age=${OAUTH_STATE_MAX_AGE_SECONDS}; SameSite=Lax`;
    return;
  }
  const helpers = await getServerHelpers();
  if (!helpers) return;
  helpers.setCookie(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: OAUTH_STATE_MAX_AGE_SECONDS,
  });
}

export async function getOAuthStateCookie(): Promise<string | null> {
  if (typeof document !== "undefined") {
    const value = document.cookie
      .split(";")
      .map((c) => c.trim().split("="))
      .find(([name]) => name === OAUTH_STATE_COOKIE_NAME)?.[1];
    return value ? decodeURIComponent(value) : null;
  }
  const helpers = await getServerHelpers();
  if (!helpers) return null;
  return helpers.getCookie(OAUTH_STATE_COOKIE_NAME) || null;
}

export async function getOAuthStateCookieFromRequest(request: Request): Promise<string | null> {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;
  const cookies = cookieHeader.split(";").map((c) => c.trim().split("="));
  const stateCookie = cookies.find(([name]) => name === OAUTH_STATE_COOKIE_NAME);
  const raw = stateCookie?.[1] ? decodeURIComponent(stateCookie[1]) : null;
  return raw || null;
}

export async function clearOAuthStateCookie() {
  if (typeof document !== "undefined") {
    document.cookie = `${OAUTH_STATE_COOKIE_NAME}=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`;
    return;
  }
  const helpers = await getServerHelpers();
  if (!helpers) return;
  helpers.deleteCookie(OAUTH_STATE_COOKIE_NAME, {
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  });
}
