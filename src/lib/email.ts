// Server-only email sending. The transport is modular: the app currently sends
// via Gmail SMTP (see ./email-smtp.ts). Another provider (e.g. Resend) can be
// swapped in later without touching the auth/template code by implementing the
// same sendEmail contract.
//
// The caller decides what to do when the email service is not configured.

import { sendViaSmtp } from "./email-smtp";

type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

type SendEmailResult =
  | { ok: true }
  | { ok: false; reason: "not_configured" }
  | { ok: false; reason: "smtp_failed"; error: string };

/**
 * Logs a development-only OTP to the server console so the auth flow can be
 * completed locally without a configured SMTP transport. Only used in
 * development when no email provider is configured.
 */
export function logDevOtp(email: string, code: string, purpose: string): void {
  console.log("\n========== [DEV OTP] ==========");
  console.log(`Purpose: ${purpose}`);
  console.log(`Email: ${email}`);
  console.log(`Code: ${code}`);
  console.log("================================\n");
}

export async function sendEmail({
  to,
  subject,
  html,
  text,
}: SendEmailInput): Promise<SendEmailResult> {
  // [TRACE] correlated with the requestId from auth.ts
  console.log(
    `[TRACE] sendEmail ENTER to=${to} subject=${subject} | configured(EMAIL_USER=${!!process.env.EMAIL_USER}, EMAIL_PASS=${!!process.env.EMAIL_PASS}, EMAIL_HOST=${process.env.EMAIL_HOST || "smtp.gmail.com"})`,
  );

  let result;
  try {
    result = await sendViaSmtp({ to, subject, html, text });
  } catch (err) {
    console.error(`[TRACE] sendEmail THREW: ${err instanceof Error ? err.message : String(err)}`);
    throw err;
  }

  console.log(`[TRACE] sendEmail sendViaSmtp RESULT: ${JSON.stringify(result)}`);

  if (result.ok) {
    console.log(`[TRACE] sendEmail OK`);
    return { ok: true };
  }

  // Treat "not configured" (missing EMAIL_USER / EMAIL_PASS) as not_configured
  // so callers can fall back to the dev console OTP.
  if (result.error.includes("not configured")) {
    console.log(`[TRACE] sendEmail -> not_configured`);
    return { ok: false, reason: "not_configured" };
  }

  console.error(`[email] SMTP error: ${result.error}`);
  console.log(`[TRACE] sendEmail -> smtp_failed`);
  return { ok: false, reason: "smtp_failed", error: result.error };
}

function baseEmailHtml(code: string, intro: string, footer: string): string {
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;">
    <h2 style="margin:0 0 8px;color:#1e293b;">Karate Learning Platform</h2>
    <p style="color:#475569;">${intro}</p>
    <p style="font-size:34px;font-weight:bold;letter-spacing:10px;color:#b45309;text-align:center;margin:20px 0;">${code}</p>
    <p style="color:#475569;font-size:13px;">${footer}</p>
  </div>`;
}

export function verificationEmailHtml(code: string, fullName?: string): string {
  const intro = fullName
    ? `Hello ${fullName},<br/>Your email verification code is:`
    : "Hello,<br/>Your email verification code is:";
  return baseEmailHtml(
    code,
    intro,
    "This code expires in 10 minutes. If you did not request it, you can safely ignore this email.",
  );
}

export function resetPasswordEmailHtml(code: string): string {
  return baseEmailHtml(
    code,
    "We received a request to reset your password. Your reset code is:",
    "This code expires in 10 minutes. If you did not request a password reset, you can safely ignore this email.",
  );
}

export function approvalEmailHtml(fullName: string): string {
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;">
    <h2 style="margin:0 0 8px;color:#047857;">Account Approved!</h2>
    <p style="color:#475569;">Hello ${fullName},</p>
    <p style="color:#475569;">Congratulations! Your Egyptian Karate Federation referee account has been verified and approved by an administrator.</p>
    <p style="color:#475569;">You can now log in and access all platform features.</p>
  </div>`;
}

export function rejectionEmailHtml(fullName: string, reason?: string): string {
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;">
    <h2 style="margin:0 0 8px;color:#b91c1c;">Verification Request Status</h2>
    <p style="color:#475569;">Hello ${fullName},</p>
    <p style="color:#475569;">We regret to inform you that your referee verification request was not approved.</p>
    ${reason ? `<p style="color:#b91c1c;font-weight:bold;">Reason: ${reason}</p>` : ""}
    <p style="color:#475569;">If you believe this is an error, please contact the platform administration.</p>
  </div>`;
}

export function needMoreDocumentsEmailHtml(fullName: string, notes?: string): string {
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;">
    <h2 style="margin:0 0 8px;color:#d97706;">Additional Documents Required</h2>
    <p style="color:#475569;">Hello ${fullName},</p>
    <p style="color:#475569;">Our administration team requires updated or clearer documents to process your referee verification.</p>
    ${notes ? `<p style="color:#d97706;font-weight:bold;">Admin Notes: ${notes}</p>` : ""}
    <p style="color:#475569;">Please log in to re-upload your referee ID card and selfie holding the card.</p>
  </div>`;
}

export function suspendedEmailHtml(fullName: string, reason?: string): string {
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;">
    <h2 style="margin:0 0 8px;color:#b45309;">Account Suspended</h2>
    <p style="color:#475569;">Hello ${fullName},</p>
    <p style="color:#475569;">Your referee account has been suspended by an administrator. You can no longer access the platform.</p>
    ${reason ? `<p style="color:#b45309;font-weight:bold;">Reason: ${reason}</p>` : ""}
    <p style="color:#475569;">If you believe this is an error, please contact the platform administration.</p>
  </div>`;
}

export function reactivatedEmailHtml(fullName: string, notes?: string): string {
  return `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;">
    <h2 style="margin:0 0 8px;color:#047857;">Account Reactivated</h2>
    <p style="color:#475569;">Hello ${fullName},</p>
    <p style="color:#475569;">Your referee account has been reactivated. You can now log in and access all platform features.</p>
    ${notes ? `<p style="color:#047857;font-weight:bold;">Admin Notes: ${notes}</p>` : ""}
  </div>`;
}

export function chatDigestEmailHtml(unreadCount: number, chatNames: string[]): string {
  const displayNames = chatNames.slice(0, 3).join(", ");
  const moreText = chatNames.length > 3 ? ` and ${chatNames.length - 3} more` : "";
  
  return `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;">
      <h2 style="margin:0 0 8px;color:#d4af37;">You have ${unreadCount} unread message(s)</h2>
      <p style="color:#475569;">Hello,</p>
      <p style="color:#475569;">You have new unread messages in conversations with: <strong>${displayNames}${moreText}</strong>.</p>
      <p style="margin-top:20px;">
        <a href="https://karate-mastery-hub.vercel.app/chat" style="display:inline-block;background-color:#d4af37;color:white;padding:10px 20px;text-decoration:none;border-radius:6px;font-weight:bold;">
          View Messages
        </a>
      </p>
      <p style="font-size:12px;color:#94a3b8;margin-top:30px;">
        This is an automated digest from Karate Mastery Hub.
      </p>
    </div>
  `;
}
