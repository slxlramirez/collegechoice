"use server";

import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import {
  LOGIN_LINK_MINUTES,
  createSignInLink,
  isBootstrapEmail,
  normalizeEmail,
  recentLinkCount,
} from "@/lib/auth";
import { sendMail, signInEmail } from "@/lib/email";

export type LoginState = {
  status: "idle" | "sent" | "error";
  message?: string;
  devLink?: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function requestSignIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  if (!EMAIL_RE.test(email)) {
    return { status: "error", message: "Enter a valid email address." };
  }

  const db = await getDb();
  const user = await db.query.users.findFirst({ where: eq(schema.users.email, email) });

  // This app is invite-only. Unknown emails get the same "check your email"
  // response so the page doesn't reveal who has an account.
  if (!user && !isBootstrapEmail(email)) {
    return { status: "sent" };
  }

  if ((await recentLinkCount(email)) >= 5) {
    return { status: "error", message: "Too many sign-in links requested. Try again in an hour." };
  }

  const link = await createSignInLink(email, LOGIN_LINK_MINUTES * 60 * 1000);
  const { devLink } = await sendMail(signInEmail(email, link, LOGIN_LINK_MINUTES), link);
  return { status: "sent", devLink };
}
