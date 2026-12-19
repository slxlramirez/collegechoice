import "server-only";
import crypto from "node:crypto";
import { and, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

// Invite codes: how a new family starts its own workspace (/start). Made with deploy/codes.sh
// (POST /api/internal/codes) or, locally, seeded with the fixtures. A code only opens an empty
// workspace; everyone after the first person joins by invite from inside the app.

// No 0/O, 1/I/L: codes get read aloud and typed from texts.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Uppercase letters and digits only, so "kidney-7f3k", "KIDNEY 7F3K" and "KIDNEY7F3K" are one code. */
export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 32);
}

/** "BEAN7K4P" → "BEAN-7K4P" for display (codes of 8 made here; custom ones are shown as typed). */
export function displayCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

function randomCode(): string {
  const bytes = crypto.randomBytes(8);
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

/** A code that still works: not expired and not used up. */
function usable(now = new Date()) {
  return and(
    lt(schema.accessCodes.uses, schema.accessCodes.maxUses),
    or(isNull(schema.accessCodes.expiresAt), gt(schema.accessCodes.expiresAt, now)),
  );
}

export async function codeIsUsable(code: string): Promise<boolean> {
  const c = normalizeCode(code);
  if (!c) return false;
  const db = await getDb();
  const row = await db.query.accessCodes.findFirst({ where: and(eq(schema.accessCodes.code, c), usable()) });
  return Boolean(row);
}

/** Uses one go of the code, atomically. False if it was used up or expired in the meantime. */
export async function redeemCode(code: string): Promise<boolean> {
  const db = await getDb();
  const rows = await db
    .update(schema.accessCodes)
    .set({ uses: sql`${schema.accessCodes.uses} + 1`, lastUsedAt: new Date() })
    .where(and(eq(schema.accessCodes.code, normalizeCode(code)), usable()))
    .returning({ code: schema.accessCodes.code });
  return rows.length > 0;
}

export type NewCode = { code?: string; note?: string; maxUses?: number; days?: number | null };

/** Makes a code (random unless one is given). Days: null or 0 = never expires. */
export async function createCode(input: NewCode) {
  const code = input.code ? normalizeCode(input.code) : randomCode();
  if (code.length < 6) throw new Error("A code needs at least 6 letters or digits.");
  const maxUses = Math.max(1, Math.min(500, Math.round(input.maxUses ?? 1)));
  const days = input.days ?? 30;
  const db = await getDb();
  const [row] = await db
    .insert(schema.accessCodes)
    .values({
      code,
      note: (input.note ?? "").slice(0, 200),
      maxUses,
      expiresAt: days ? new Date(Date.now() + days * 86_400_000) : null,
    })
    .onConflictDoNothing()
    .returning();
  if (!row) throw new Error(`The code ${displayCode(code)} already exists.`);
  return row;
}

/** Every code, newest first, with the families each one started. */
export async function listCodes() {
  const db = await getDb();
  const codes = await db.query.accessCodes.findMany({ orderBy: (t, { desc }) => [desc(t.createdAt)] });
  const families = await db
    .select({ code: schema.households.accessCode, name: schema.households.name, createdAt: schema.households.createdAt })
    .from(schema.households)
    .where(sql`${schema.households.accessCode} is not null`);
  return codes.map((c) => ({ ...c, families: families.filter((f) => f.code === c.code).map((f) => f.name) }));
}

/** Ends a code now (it stays listed, with the families it started). */
export async function revokeCode(code: string): Promise<boolean> {
  const db = await getDb();
  const rows = await db
    .update(schema.accessCodes)
    .set({ expiresAt: new Date() })
    .where(eq(schema.accessCodes.code, normalizeCode(code)))
    .returning({ code: schema.accessCodes.code });
  return rows.length > 0;
}
