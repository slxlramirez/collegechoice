import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { appUrl } from "./auth";
import { appealOpsEmail, appealQueuedEmail, appealReadyEmail, sendMail, type AppealKind } from "./email";

// Special circumstances, while a request waits for a review (no APPEAL_AUTO, or the API failed):
// the parent who asked gets "we have it" straight away, OPS_EMAIL hears that a family is waiting,
// and every parent in the family gets "it's ready" when the review stores the result
// (deploy/appeal.sh *-apply). Parents only, like the pages. The emails say which step and link to
// it; nothing from the story, the documents or the case is ever in them.
//
// A failed email never fails the request or the apply: it's logged and the page still shows where
// things stand.

const COLUMN = { case: "caseRequestedAt", letter: "letterRequestedAt", plan: "requestedAt" } as const;
const PAGE: Record<AppealKind, string> = { case: "interview", letter: "letter", plan: "schools" };
const APPLY: Record<AppealKind, string> = { case: "case-pending", letter: "letter-pending", plan: "pending" };

const link = (kind: AppealKind) => `${appUrl()}/aid/special-circumstances/${PAGE[kind]}`;
const firstName = (name: string) => name.trim().split(/\s+/)[0] || "";

async function send(mail: Parameters<typeof sendMail>[0], url: string): Promise<boolean> {
  try {
    await sendMail(mail, url);
    return true;
  } catch (err) {
    console.error(`[appeal-notices] "${mail.subject}" not sent:`, err instanceof Error ? err.message : err);
    return false;
  }
}

/** Is this family's request for `kind` waiting for a review right now? */
export async function appealWaiting(householdId: string, kind: AppealKind): Promise<boolean> {
  const db = await getDb();
  const packet = await db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, householdId) });
  return Boolean(packet?.[COLUMN[kind]]);
}

/** A request just went into the queue: tell the parent who asked, and whoever does the reviews. */
export async function notifyAppealQueued(householdId: string, userId: string, kind: AppealKind): Promise<void> {
  const db = await getDb();
  const me = await db.query.users.findFirst({ where: and(eq(schema.users.id, userId), eq(schema.users.householdId, householdId)) });
  if (me) await send(appealQueuedEmail(me.email, firstName(me.name), kind, link(kind)), link(kind));
  const ops = (process.env.OPS_EMAIL ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!ops.length) console.warn(`[appeal-notices] a ${kind} is waiting for household ${householdId}, and OPS_EMAIL isn't set, so nobody was told`);
  for (const to of ops) await send(appealOpsEmail(to, kind, householdId, `./deploy/appeal.sh ${APPLY[kind]}`), link(kind));
}

/** The review stored the result: tell every parent in the family who has signed in. */
export async function notifyAppealReady(householdId: string, kind: AppealKind): Promise<number> {
  const db = await getDb();
  const parents = (await db.query.users.findMany({ where: and(eq(schema.users.householdId, householdId), eq(schema.users.role, "parent")) })).filter((u) => u.lastLoginAt);
  let sent = 0;
  for (const u of parents) if (await send(appealReadyEmail(u.email, firstName(u.name), kind, link(kind)), link(kind))) sent++;
  return sent;
}
