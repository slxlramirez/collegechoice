"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import { codeIsUsable, normalizeCode } from "@/lib/access-codes";
import { LOGIN_LINK_MINUTES, createSignInLink, endSession, normalizeEmail, recentLinkCount } from "@/lib/auth";
import { sendMail, signInEmail, startEmail } from "@/lib/email";

export type StartState = { status: "idle" | "sent" | "error"; message?: string; devLink?: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Step one for a new family: a working invite code, who they are and their email. It only sends a
 * link; the family is made when the link is used (auth/verify), and that's when the code is spent.
 */
export async function startWithCode(_prev: StartState, formData: FormData): Promise<StartState> {
  const code = normalizeCode(String(formData.get("code") ?? ""));
  const role = String(formData.get("role") ?? "");
  const email = normalizeEmail(String(formData.get("email") ?? ""));

  if (role !== "parent" && role !== "student") return { status: "error", message: "Pick parent or student first." };
  if (!EMAIL_RE.test(email)) return { status: "error", message: "Enter a valid email address." };
  if (!(await codeIsUsable(code))) {
    return { status: "error", message: "That code doesn't work. Check it against the text you got, or ask whoever sent it for a new one." };
  }
  if ((await recentLinkCount(email)) >= 5) {
    return { status: "error", message: "Too many links requested for that address. Try again in an hour." };
  }

  const db = await getDb();
  const existing = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  // Someone already in a family just gets a normal sign-in link (and the page doesn't say so).
  const link = existing
    ? await createSignInLink(email, LOGIN_LINK_MINUTES * 60 * 1000)
    : await createSignInLink(email, LOGIN_LINK_MINUTES * 60 * 1000, { code, role });
  const mail = existing ? signInEmail(email, link, LOGIN_LINK_MINUTES) : startEmail(email, link, LOGIN_LINK_MINUTES);
  const { devLink } = await sendMail(mail, link);
  return { status: "sent", devLink };
}

/** Signed in to one family and starting another: sign out, then back to /start with the code. */
export async function signOutToStart(formData: FormData): Promise<void> {
  await endSession();
  const code = normalizeCode(String(formData.get("code") ?? ""));
  redirect(code ? `/start?code=${code}` : "/start");
}
