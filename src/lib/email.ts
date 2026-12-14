import "server-only";
import nodemailer from "nodemailer";

type Mail = { to: string; subject: string; text: string; html: string };

export type SendResult = { devLink?: string };

/**
 * Sends mail through SMTP_URL (e.g. smtps://user:pass@smtp.resend.com:465).
 * Without SMTP_URL in development, the link is printed to the server console
 * and returned so the page can show it. In production SMTP_URL is required.
 */
export async function sendMail(mail: Mail, link: string): Promise<SendResult> {
  const smtp = process.env.SMTP_URL;
  if (!smtp) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SMTP_URL is not configured; cannot send sign-in email.");
    }
    console.log(`\n[dev email] to=${mail.to} subject="${mail.subject}"\n  ${link}\n`);
    return { devLink: link };
  }
  const transport = nodemailer.createTransport(smtp);
  await transport.sendMail({
    from: process.env.EMAIL_FROM ?? "Keep Your Kidneys <no-reply@orangepulley.com>",
    ...mail,
  });
  return {};
}

function layout(heading: string, body: string, link: string, cta: string, footer: string): string {
  return `<!doctype html><html><body style="margin:0;background:#faf5ef;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#26182a">
<div style="max-width:480px;margin:40px auto;background:#fff;border-radius:16px;padding:32px;border:1px solid #ebe0d8">
<p style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-size:18px;font-weight:700;letter-spacing:-.01em;color:#26182a">keep your <span style="color:#b4326c">kidneys</span></p>
<h1 style="margin:0 0 16px;font-size:22px">${heading}</h1>
<p style="margin:0 0 24px;line-height:1.5">${body}</p>
<a href="${link}" style="display:inline-block;background:#4a1d45;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600">${cta}</a>
<p style="margin:24px 0 0;font-size:13px;color:#6b5c6b;line-height:1.5">${footer}</p>
</div></body></html>`;
}

export function signInEmail(to: string, link: string, minutes: number): Mail {
  return {
    to,
    subject: "Your Keep Your Kidneys sign-in link",
    text: `Sign in to Keep Your Kidneys:\n\n${link}\n\nThis link works once and expires in ${minutes} minutes. If you didn't ask for it, ignore this email.`,
    html: layout(
      "Sign in",
      "Tap the button to sign in. No password needed.",
      link,
      "Sign in",
      `This link works once and expires in ${minutes} minutes. If you didn't ask for it, you can ignore this email.`,
    ),
  };
}

export function inviteEmail(to: string, inviterName: string, householdName: string, link: string, days: number): Mail {
  return {
    to,
    subject: `${inviterName} invited you to Keep Your Kidneys`,
    text: `${inviterName} invited you to join "${householdName}" on Keep Your Kidneys, where your family is choosing a college and working out how to pay for it.\n\nAccept the invite:\n\n${link}\n\nThis link expires in ${days} days.`,
    html: layout(
      "You're invited",
      `${escapeHtml(inviterName)} invited you to join <strong>${escapeHtml(householdName)}</strong> on Keep Your Kidneys, where your family is choosing a college and working out how to pay for it.`,
      link,
      "Accept invite",
      `This link works once and expires in ${days} days. After that you can sign in any time with your email.`,
    ),
  };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** "Something didn't work" note about an intake email, to the family member who sent it. */
export function intakeNoticeEmail(to: string, aboutSubject: string, problems: string[], inboxLink: string): Mail {
  const list = problems.map((p) => `- ${p}`).join("\n");
  return {
    to,
    subject: `Keep Your Kidneys: a problem with "${aboutSubject || "your email"}"`,
    text: `About the email you sent to Keep Your Kidneys ("${aboutSubject || "no subject"}"):\n\n${list}\n\nYou can see it, paste it again or attach the PDF on the Inbox page:\n${inboxLink}`,
    html: layout(
      "Something didn't work",
      `About the email you sent ("${escapeHtml(aboutSubject || "no subject")}"):<ul style="margin:12px 0 0;padding-left:20px">${problems.map((p) => `<li style="margin:4px 0">${escapeHtml(p)}</li>`).join("")}</ul>`,
      inboxLink,
      "Open the Inbox",
      "You can paste the email or attach the PDF there instead. Replies to this email aren't read.",
    ),
  };
}
