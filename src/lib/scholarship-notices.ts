import "server-only";
import { and, eq, gt, inArray, isNotNull, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Scholarship, User } from "@/db/schema";
import { appUrl } from "./auth";
import { scholarshipNoticeEmail, sendMail, type NoticeLine } from "./email";
import { daysFromToday, money, shortDate } from "./format";

// "It's on the board": when someone puts a scholarship on the family's board (Track on the
// Scholarships page, or "Add to scholarships" on Home), everyone else in the family who has joined
// (signed in once) and has scholarship emails on (users.notify_scholarships, on by default, a
// switch on Profile) gets an email about it. The "Apply" to-do it adds then carries the reminder
// ladder (lib/reminders.ts).
//
// lib/scholarship-tracking.ts stamps tracked_by_id / tracked_at when one comes onto the board and
// clears them when it goes back off. This sends once a person has gone QUIET_MS without adding
// another, so tracking five in a row is one email, and taking one back off before then sends
// nothing. tracked_notice_at marks it sent. Adds older than a day that never went out (server down
// for a day, mail failing) are dropped rather than sent late.
//
// src/instrumentation.ts checks every minute. On everywhere (development prints the email to the
// console unless SMTP_URL is set); NOTICES=0 turns it off.

export const QUIET_MS = 2 * 60_000;
const MAX_AGE_MS = 24 * 60 * 60_000;

const firstName = (u: Pick<User, "name">) => u.name.trim().split(/\s+/)[0] || "";

/** Hears about what `actorId` puts on the board: everyone else in the family who has joined (signed in once) and has it on. */
export function getsNotice(u: Pick<User, "id" | "notifyScholarships" | "lastLoginAt">, actorId: string): boolean {
  return u.id !== actorId && u.notifyScholarships && !!u.lastLoginAt;
}

/** Who hears about it when `actorId` puts a scholarship on the board, the student first. */
export function noticeRecipientsOf<U extends Pick<User, "id" | "role" | "notifyScholarships" | "lastLoginAt">>(family: U[], actorId: string): U[] {
  return family.filter((u) => getsNotice(u, actorId)).sort((a, b) => Number(b.role === "student") - Number(a.role === "student"));
}

export async function noticeRecipients(householdId: string, actorId: string): Promise<User[]> {
  const db = await getDb();
  return noticeRecipientsOf(await db.query.users.findMany({ where: eq(schema.users.householdId, householdId) }), actorId);
}

/** "Maya", "Maya and Pat", "Maya, Pat and Sam" (first names; "your student" / "a parent" if blank). */
export function namesList(users: Pick<User, "name" | "role">[]): string {
  const names = users.map((u) => firstName(u) || (u.role === "student" ? "your student" : "a parent"));
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

function line(s: Scholarship): NoticeLine {
  const amount = s.amountMax ? (s.amountMin === s.amountMax ? money(s.amountMax) : `Up to ${money(s.amountMax)}`) : s.amountMin ? money(s.amountMin) : s.amountText;
  let due = s.deadlineNote ? s.deadlineNote : "no deadline listed";
  if (s.deadline) {
    const days = daysFromToday(s.deadline);
    due = `due ${shortDate(s.deadline)}${days === 0 ? ", today" : days === 1 ? ", tomorrow" : days > 1 ? `, in ${days} days` : ""}`;
  }
  const lower = (r: string) => (/^[A-Z][a-z]/.test(r) ? r[0].toLowerCase() + r.slice(1) : r); // "Essay" → "essay", "FAFSA" stays
  const needs = s.requirements.length ? `needs ${s.requirements.slice(0, 3).map(lower).join(", ")}` : "";
  return { name: s.name, link: `${appUrl()}/scholarships#s-${s.id}`, meta: [amount, due, needs].filter(Boolean).join(" · ") };
}

type Batch = { householdId: string; actorId: string; ids: string[] };

/** The batches ready to go at `now`: one per person who added some, once they've gone quiet. */
export async function readyNotices(now = new Date()): Promise<Batch[]> {
  const db = await getDb();
  const pending = await db
    .select({ id: schema.scholarships.id, householdId: schema.scholarships.householdId, actorId: schema.scholarships.trackedById, at: schema.scholarships.trackedAt })
    .from(schema.scholarships)
    .where(
      and(
        isNotNull(schema.scholarships.trackedById),
        isNull(schema.scholarships.trackedNoticeAt),
        gt(schema.scholarships.trackedAt, new Date(now.getTime() - MAX_AGE_MS)),
      ),
    );
  const groups = new Map<string, Batch & { last: number }>();
  for (const p of pending) {
    const key = `${p.householdId}|${p.actorId}`;
    const g = groups.get(key) ?? { householdId: p.householdId, actorId: p.actorId!, ids: [], last: 0 };
    g.ids.push(p.id);
    g.last = Math.max(g.last, p.at!.getTime());
    groups.set(key, g);
  }
  return [...groups.values()].filter((g) => now.getTime() - g.last >= QUIET_MS).map(({ householdId, actorId, ids }) => ({ householdId, actorId, ids }));
}

/**
 * Sends what's ready. Each batch is claimed (tracked_notice_at set) before its emails go out, so two
 * runs at once can't both send it; if every email in it fails, the claim is released for the next run.
 */
export async function runNotices(now = new Date()): Promise<{ sent: number; failed: number }> {
  const db = await getDb();
  const out = { sent: 0, failed: 0 };
  for (const b of await readyNotices(now)) {
    const claimed = await db
      .update(schema.scholarships)
      .set({ trackedNoticeAt: now })
      .where(and(inArray(schema.scholarships.id, b.ids), eq(schema.scholarships.trackedById, b.actorId), isNull(schema.scholarships.trackedNoticeAt)))
      .returning();
    if (!claimed.length) continue;
    claimed.sort((a, c) => (a.deadline ?? "9999").localeCompare(c.deadline ?? "9999") || a.name.localeCompare(c.name));

    const family = await db.query.users.findMany({ where: eq(schema.users.householdId, b.householdId) });
    const actor = family.find((u) => u.id === b.actorId);
    const students = family.filter((u) => u.role === "student");
    const to = noticeRecipientsOf(family, b.actorId);
    const studentToo = students.some((s) => to.includes(s));
    const lines = claimed.map(line);
    const boardLink = `${appUrl()}/scholarships`;

    let ok = 0;
    for (const u of to) {
      const mail = scholarshipNoticeEmail({
        to: u.email,
        role: u.role,
        name: firstName(u),
        actor: actor ? firstName(actor) : "",
        actorIsStudent: actor?.role === "student",
        studentName: students.length === 1 ? firstName(students[0]) : "",
        studentToo,
        boardLink,
        lines,
      });
      try {
        await sendMail(mail, lines.length === 1 ? lines[0].link : boardLink);
        ok++;
        out.sent++;
      } catch (err) {
        out.failed++;
        console.error(`scholarship notices: email to user ${u.id} failed`, err);
      }
    }
    if (to.length && !ok) {
      await db
        .update(schema.scholarships)
        .set({ trackedNoticeAt: null })
        .where(inArray(schema.scholarships.id, claimed.map((s) => s.id)));
    }
  }
  return out;
}

export function noticesEnabled(): boolean {
  return process.env.NOTICES !== "0";
}

/** Called once at server start (src/instrumentation.ts). */
export function startNoticeTimer(): void {
  const g = globalThis as unknown as { __noticeTimer?: NodeJS.Timeout; __noticeRunning?: boolean };
  if (!noticesEnabled() || g.__noticeTimer) return;
  const tick = async () => {
    if (g.__noticeRunning) return;
    g.__noticeRunning = true;
    try {
      const r = await runNotices();
      if (r.sent || r.failed) console.log(`scholarship notices: sent ${r.sent} email(s)${r.failed ? `, ${r.failed} failed` : ""}`);
    } catch (err) {
      console.error("scholarship notices: run failed", err);
    } finally {
      g.__noticeRunning = false;
    }
  };
  g.__noticeTimer = setInterval(tick, 60_000);
  g.__noticeTimer.unref?.();
  void tick();
}
