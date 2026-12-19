import "server-only";
import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Role, User } from "@/db/schema";

const SESSION_COOKIE = "cc_session";
const SESSION_DAYS = 30;

export const LOGIN_LINK_MINUTES = 30;
export const INVITE_LINK_DAYS = 7;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function randomToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/** Emails allowed to create the family's household on first sign-in. */
export function isBootstrapEmail(email: string): boolean {
  const list = (process.env.BOOTSTRAP_PARENT_EMAILS ?? "")
    .split(",")
    .map(normalizeEmail)
    .filter(Boolean);
  return list.includes(normalizeEmail(email));
}

export function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

// ---------------------------------------------------------------------------
// Sign-in links

/** Count of links issued to this email in the last hour (simple rate limit). */
export async function recentLinkCount(email: string): Promise<number> {
  const db = await getDb();
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.loginTokens)
    .where(
      and(
        eq(schema.loginTokens.email, normalizeEmail(email)),
        gt(schema.loginTokens.createdAt, new Date(Date.now() - 60 * 60 * 1000)),
      ),
    );
  return row?.n ?? 0;
}

/** A new family's first link carries the invite code and the role they picked at /start. */
export type Signup = { code: string; role: Role };

/** Creates a one-time sign-in token and returns the full URL to email. */
export async function createSignInLink(email: string, ttlMs: number, signup?: Signup): Promise<string> {
  const db = await getDb();
  const token = randomToken();
  await db.insert(schema.loginTokens).values({
    tokenHash: hashToken(token),
    email: normalizeEmail(email),
    expiresAt: new Date(Date.now() + ttlMs),
    signupCode: signup?.code ?? null,
    signupRole: signup?.role ?? null,
  });
  return `${appUrl()}/auth/verify?token=${encodeURIComponent(token)}`;
}

/** Marks a token used and returns its email (and sign-up, if any), or null if invalid/expired/used. */
export async function consumeSignInToken(token: string): Promise<{ email: string; signup: Signup | null } | null> {
  const db = await getDb();
  const rows = await db
    .update(schema.loginTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(schema.loginTokens.tokenHash, hashToken(token)),
        isNull(schema.loginTokens.usedAt),
        gt(schema.loginTokens.expiresAt, new Date()),
      ),
    )
    .returning({ email: schema.loginTokens.email, code: schema.loginTokens.signupCode, role: schema.loginTokens.signupRole });
  const row = rows[0];
  if (!row) return null;
  return { email: row.email, signup: row.code && row.role ? { code: row.code, role: row.role } : null };
}

// ---------------------------------------------------------------------------
// Sessions

export async function startSession(userId: string): Promise<void> {
  const db = await getDb();
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(schema.sessions).values({ idHash: hashToken(token), userId, expiresAt });
  await db.update(schema.users).set({ lastLoginAt: new Date() }).where(eq(schema.users.id, userId));
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(schema.sessions).where(eq(schema.sessions.idHash, hashToken(token)));
  }
  jar.delete(SESSION_COOKIE);
}

/** The signed-in user, or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const rows = await db
    .select({ user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
    .where(and(eq(schema.sessions.idHash, hashToken(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  return rows[0]?.user ?? null;
});

/** Use at the top of any signed-in page or server action. */
export async function requireUser(): Promise<User> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Parent-only areas (finances, invites). Students get a 404, not a hint. */
export async function requireParent(): Promise<User> {
  const user = await requireUser();
  if (user.role !== "parent") notFound();
  return user;
}
