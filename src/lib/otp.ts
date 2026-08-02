// Server-only OTP utilities. Never import this module from client components.
// OTP codes are never stored in the database — only an HMAC-SHA256 hash is stored.

export const OTP_LENGTH = 6;
export const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds

function getPepper(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret === "your-session-secret-here") {
    throw new Error("SESSION_SECRET must be set to a secure value to generate OTP hashes.");
  }
  return secret;
}

async function getCrypto() {
  return await import("node:crypto");
}

export async function generateOtp(): Promise<string> {
  const crypto = await getCrypto();
  const min = 100000;
  const max = 999999;
  const bytes = crypto.randomBytes(4);
  const num = bytes.readUInt32BE(0);
  return String((num % (max - min + 1)) + min);
}

export async function hashOtp(code: string): Promise<string> {
  const crypto = await getCrypto();
  return crypto.createHmac("sha256", getPepper()).update(code).digest("hex");
}

export async function verifyOtp(code: string, hash: string): Promise<boolean> {
  const crypto = await getCrypto();
  const expected = Buffer.from(await hashOtp(code));
  const actual = Buffer.from(hash);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function isOtpExpired(expiresAt: Date): boolean {
  return expiresAt.getTime() <= Date.now();
}

