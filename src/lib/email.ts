// Server-only email sending via the Resend HTTP API (no extra dependency).
// The caller decides what to do when the email service is not configured.

const RESEND_API_URL = "https://api.resend.com/emails";

type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

type SendEmailResult = { ok: true } | { ok: false; reason: "not_configured" };

export async function sendEmail({
  to,
  subject,
  html,
  text,
}: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;

  if (!apiKey || !from) {
    return { ok: false, reason: "not_configured" };
  }

  const response = await fetch(RESEND_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to, subject, html, text }),
  });

  if (!response.ok) {
    const body = await response.text();
    console.error(`[email] Resend error ${response.status}: ${body}`);
    throw new Error("Failed to send email. Please try again later.");
  }

  return { ok: true };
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
