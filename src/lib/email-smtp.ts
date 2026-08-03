// Gmail SMTP transport built on Node's built-in net/tls modules.
// No external dependencies are required. Config is read from environment:
//   EMAIL_HOST    (default smtp.gmail.com)
//   EMAIL_PORT    (default 465)
//   EMAIL_SECURE  (default true — implicit TLS over port 465)
//   EMAIL_USER    (required — the Gmail address)
//   EMAIL_PASS    (required — a Gmail App Password)
//   EMAIL_FROM    (defaults to EMAIL_USER)
//
// This module is transport-only. The public `sendEmail` API in ./email.ts
// delegates to it so another provider (e.g. Resend) can be swapped in later
// without touching the rest of the application.

import { connect as tlsConnect, type ConnectionOptions } from "node:tls";
import { connect as netConnect, type Socket } from "node:net";

export type SmtpResult = { ok: true } | { ok: false; error: string };

type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
};

function getSmtpConfig(): SmtpConfig | null {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;
  if (!user || !pass) return null;
  return {
    host: process.env.EMAIL_HOST || "smtp.gmail.com",
    port: Number(process.env.EMAIL_PORT || 465),
    secure: (process.env.EMAIL_SECURE || "true").toLowerCase() === "true",
    user,
    pass,
    from: process.env.EMAIL_FROM || user,
  };
}

class SmtpError extends Error {
  readonly code: number;
  constructor(message: string, code: number) {
    super(message);
    this.code = code;
  }
}

type SmtpResponse = { line: string; lines: string[] };

/**
 * Reads one complete SMTP response from the socket. A response is complete when
 * a line matches the final `NNN ` (code + space) pattern.
 */
function readResponse(socket: Socket): Promise<SmtpResponse> {
  return new Promise((resolve, reject) => {
    let buffer = "";
    const lines: string[] = [];
    const onData = (chunk: Buffer | string) => {
      buffer += chunk.toString();
      let idx: number;
      while ((idx = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, idx).replace(/\r$/, "");
        buffer = buffer.slice(idx + 1);
        lines.push(line);
        if (/^\d{3} /.test(line)) {
          cleanup();
          resolve({ line, lines });
          return;
        }
      }
    };
    const onError = (err: Error) => {
      cleanup();
      reject(err);
    };
    const onClose = () => {
      cleanup();
      reject(new Error("SMTP connection closed before a response was received"));
    };
    const cleanup = () => {
      socket.removeListener("data", onData);
      socket.removeListener("error", onError);
      socket.removeListener("close", onClose);
    };
    socket.on("data", onData);
    socket.on("error", onError);
    socket.on("close", onClose);
  });
}

async function expectCode(
  socket: Socket,
  expected: number,
  description: string,
): Promise<SmtpResponse> {
  const response = await readResponse(socket);
  const code = parseInt(response.line.slice(0, 3), 10);
  if (code !== expected) {
    throw new SmtpError(
      `SMTP ${description} failed (expected ${expected}, got ${code}): ${response.line}`,
      code,
    );
  }
  return response;
}

function writeCommand(socket: Socket, command: string): void {
  socket.write(`${command}\r\n`);
}

function buildMimeMessage(opts: {
  from: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}): string {
  const boundary = `----=_karate_${Math.random().toString(16).slice(2)}`;
  const subject = opts.subject.replace(/[\r\n]+/g, " ");
  const raw = [
    `From: ${opts.from}`,
    `To: ${opts.to}`,
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    opts.text,
    "",
    `--${boundary}`,
    "Content-Type: text/html; charset=utf-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    opts.html,
    "",
    `--${boundary}--`,
  ].join("\r\n");
  // SMTP dot-stuffing: lines that begin with '.' must be prefixed with another '.'.
  return raw.replace(/^\./gm, "..");
}

export async function sendViaSmtp(opts: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<SmtpResult> {
  const config = getSmtpConfig();
  if (!config) {
    return { ok: false, error: "SMTP is not configured (EMAIL_USER / EMAIL_PASS missing)." };
  }

  const socket: Socket = await new Promise<Socket>((resolve, reject) => {
    if (config.secure) {
      const tlsOptions: ConnectionOptions = {
        host: config.host,
        port: config.port,
        servername: config.host,
      };
      const s = tlsConnect(tlsOptions);
      s.once("secureConnect", () => resolve(s));
      s.once("error", reject);
    } else {
      const s = netConnect({ host: config.host, port: config.port });
      s.once("connect", () => resolve(s));
      s.once("error", reject);
    }
  });

  try {
    await expectCode(socket, 220, "greeting");

    writeCommand(socket, `EHLO ${config.host}`);
    await expectCode(socket, 250, "EHLO");

    const authToken = Buffer.from(`\u0000${config.user}\u0000${config.pass}`).toString("base64");
    writeCommand(socket, `AUTH PLAIN ${authToken}`);
    await expectCode(socket, 235, "AUTH PLAIN");

    writeCommand(socket, `MAIL FROM:<${config.from}>`);
    await expectCode(socket, 250, "MAIL FROM");

    writeCommand(socket, `RCPT TO:<${opts.to}>`);
    await expectCode(socket, 250, "RCPT TO");

    writeCommand(socket, "DATA");
    await expectCode(socket, 354, "DATA");

    socket.write(
      buildMimeMessage({
        from: config.from,
        to: opts.to,
        subject: opts.subject,
        html: opts.html,
        text: opts.text,
      }),
    );
    socket.write("\r\n.\r\n");
    await expectCode(socket, 250, "message body");

    writeCommand(socket, "QUIT");
    await expectCode(socket, 221, "QUIT");

    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message };
  } finally {
    socket.destroy();
  }
}
