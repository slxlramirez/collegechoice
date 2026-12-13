import "server-only";
import crypto from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { IntakeItem, User } from "@/db/schema";
import { scheduleEnrichment } from "./enrich";
import { appUrl } from "./auth";
import { intakeNoticeEmail, sendMail } from "./email";
import { IntakeActionsSchema, type IntakeActions } from "./intake-schema";

// Email intake. Two ways in:
//   - email to INTAKE_ADDRESS (SendGrid Inbound Parse posts it to /api/intake/<INTAKE_TOKEN>)
//   - paste on the Inbox page (signed in, so the sender is known)
// Then it's read (by Claude via the API when ANTHROPIC_API_KEY is set, otherwise in a Claude Code
// session through /api/internal/intake) into IntakeActions, which applyIntake() carries out.
//
// Safety, in order:
//   1. the webhook URL carries a secret token
//   2. the email must be addressed to the intake address
//   3. the From address must be a member of a household (anyone else is dropped, not stored)
//   4. it must be authentic: DKIM passes for the From domain, or SPF passes and the envelope
//      sender is the same domain. Otherwise it's kept as "held" and never read
//   5. automatic mail (out-of-office etc.) is dropped; at most 40 items a day per household
//   6. reading can only produce the small additive actions in intake-schema.ts, every one is
//      checked against the sender's household here, and every change is listed on the item

export const INTAKE_ADDRESS = (process.env.INTAKE_ADDRESS ?? "intake@collegechoice.orangepulley.com").toLowerCase();
const DAILY_LIMIT = 40;
const MAX_BODY = 100_000;
const MAX_FILE = 8 * 1024 * 1024;
const MAX_FILES_TOTAL = 15 * 1024 * 1024;
const MAX_FILES = 6;
const KEEP_TYPES = /^(application\/pdf|image\/(png|jpeg|gif|webp)|text\/plain)$/;

export type InboundFile = { filename: string; contentType: string; data: Buffer };

export function addressesIn(header: string | null | undefined): string[] {
  return [...(header ?? "").matchAll(/[A-Z0-9._%+'-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)].map((m) => m[0].toLowerCase());
}

/** SendGrid's dkim field looks like "{@gmail.com : pass}", one entry per signature. */
export function dkimPasses(dkim: string | null | undefined, domain: string): boolean {
  const d = domain.toLowerCase();
  return [...(dkim ?? "").matchAll(/@([a-z0-9.-]+)\s*:\s*(\w+)/gi)].some(
    ([, dom, res]) => res.toLowerCase() === "pass" && (dom.toLowerCase() === d || d.endsWith(`.${dom.toLowerCase()}`)),
  );
}

export function looksAutomatic(headers: string | null | undefined, subject: string | null | undefined): boolean {
  const h = headers ?? "";
  if (/^auto-submitted:\s*(?!no\b)\S/im.test(h)) return true;
  if (/^(x-autoreply|x-autorespond):/im.test(h)) return true;
  if (/^precedence:\s*(bulk|junk|auto_reply)\b/im.test(h)) return true;
  return /^\s*(auto(matic)?[ -]?reply|out of (the )?office|autoreply)\b/i.test(subject ?? "");
}

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function kindOf(type: string): string {
  if (/word|msword|opendocument\.text|rtf/.test(type)) return "a Word document";
  if (/sheet|excel|csv/.test(type)) return "a spreadsheet";
  if (/presentation|powerpoint/.test(type)) return "a slide deck";
  if (/zip|compressed/.test(type)) return "a zip file";
  return "that kind of file";
}

/** Which attachments to keep, and a plain reason for each one that isn't kept. */
function sortFiles(files: InboundFile[]): { keep: InboundFile[]; skipped: string[] } {
  const keep: InboundFile[] = [];
  const skipped: string[] = [];
  let total = 0;
  for (const f of files) {
    const type = f.contentType.split(";")[0].trim().toLowerCase();
    const name = f.filename.slice(0, 200) || "attachment";
    if (!KEEP_TYPES.test(type)) {
      // inline signature images and the like are noise; only mention real documents
      if (!/^image\//.test(type)) skipped.push(`"${name}" was skipped: ${kindOf(type)} can't be read. Save it as a PDF (File → Save as / Print → Save as PDF) and send that.`);
      continue;
    }
    if (f.data.length === 0) continue;
    if (f.data.length > MAX_FILE) {
      skipped.push(`"${name}" was skipped: it's ${(f.data.length / 1048576).toFixed(1)} MB and the limit is ${MAX_FILE / 1048576} MB per file.`);
      continue;
    }
    if (keep.length >= MAX_FILES || total + f.data.length > MAX_FILES_TOTAL) {
      skipped.push(`"${name}" was skipped: at most ${MAX_FILES} files and ${MAX_FILES_TOTAL / 1048576} MB per email. Send it on its own.`);
      continue;
    }
    total += f.data.length;
    keep.push({ filename: name, contentType: type, data: f.data });
  }
  return { keep, skipped };
}

/** Tells the sender something didn't work, by email (the Inbox shows it too). Never throws. */
export async function notifySender(item: { id: string; fromAddress: string; subject: string }, problems: string[]): Promise<void> {
  if (!problems.length || !item.fromAddress) return;
  try {
    await sendMail(intakeNoticeEmail(item.fromAddress, item.subject, problems, `${appUrl()}/inbox`), `${appUrl()}/inbox`);
  } catch (err) {
    console.error(`[intake] couldn't email ${item.fromAddress} about ${item.id}`, err);
  }
}

async function store(
  values: Omit<typeof schema.intakeItems.$inferInsert, "id">,
  files: InboundFile[],
): Promise<{ id: string; skipped: string[]; kept: number }> {
  const db = await getDb();
  const id = crypto.randomUUID();
  const { keep, skipped } = sortFiles(files);
  await db.insert(schema.intakeItems).values({ id, ...values, notices: skipped });
  if (keep.length) {
    await db.insert(schema.intakeAttachments).values(
      keep.map((f) => ({ id: crypto.randomUUID(), itemId: id, filename: f.filename, contentType: f.contentType, size: f.data.length, data: f.data })),
    );
  }
  return { id, skipped, kept: keep.length };
}

async function overDailyLimit(householdId: string): Promise<boolean> {
  const db = await getDb();
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.intakeItems)
    .where(and(eq(schema.intakeItems.householdId, householdId), gt(schema.intakeItems.receivedAt, new Date(Date.now() - 86_400_000))));
  return (row?.n ?? 0) >= DAILY_LIMIT;
}

export type InboundEmail = Partial<Record<"from" | "to" | "cc" | "subject" | "envelope" | "SPF" | "dkim" | "headers" | "text" | "html", string>>;

/** Handles one email from Inbound Parse. Returns a short outcome for the log, never throws on bad mail. */
export async function receiveEmail(f: InboundEmail, files: InboundFile[]): Promise<{ outcome: string; itemId?: string }> {
  let envelope: { to?: string[]; from?: string } = {};
  try {
    envelope = JSON.parse(f.envelope ?? "{}");
  } catch {
    // ignore
  }
  const recipients = [...(envelope.to ?? []).map((a) => a.toLowerCase()), ...addressesIn(f.to), ...addressesIn(f.cc)];
  if (!recipients.includes(INTAKE_ADDRESS)) return { outcome: "not addressed to the intake address" };

  const sender = addressesIn(f.from)[0] ?? "";
  const db = await getDb();
  const user = sender ? await db.query.users.findFirst({ where: eq(schema.users.email, sender) }) : undefined;
  if (!user) return { outcome: `dropped: ${sender || "no sender"} is not a family member` };
  if (looksAutomatic(f.headers, f.subject)) return { outcome: "dropped: automatic reply" };

  const domain = sender.split("@")[1] ?? "";
  const envDomain = (envelope.from ?? "").toLowerCase().split("@")[1] ?? "";
  const dkimOk = dkimPasses(f.dkim, domain);
  const spfOk = (f.SPF ?? "").toLowerCase() === "pass" && envDomain === domain;
  const authCheck = `DKIM ${dkimOk ? "pass" : "no"} (${(f.dkim ?? "none").slice(0, 120)}) · SPF ${f.SPF ?? "none"} (envelope ${envelope.from ?? "?"})`;

  const body = ((f.text ?? "").trim() ? f.text! : htmlToText(f.html ?? "")).slice(0, MAX_BODY);
  const base = {
    householdId: user.householdId,
    userId: user.id,
    source: "email" as const,
    fromAddress: sender,
    subject: (f.subject ?? "").slice(0, 300),
    body,
    authCheck,
  };

  if (!dkimOk && !spfOk) {
    const reason = `It didn't pass the check that it really came from ${sender}, so it wasn't read. If you sent it, paste it on the Inbox page instead.`;
    const { id } = await store({ ...base, body: "", status: "held", reason }, []);
    await notifySender({ id, fromAddress: sender, subject: base.subject }, [reason]);
    return { outcome: "held: failed SPF/DKIM", itemId: id };
  }
  if (await overDailyLimit(user.householdId)) {
    const reason = `More than ${DAILY_LIMIT} emails today, so this one wasn't read. Send it again tomorrow.`;
    const { id } = await store({ ...base, body: "", status: "held", reason }, []);
    await notifySender({ id, fromAddress: sender, subject: base.subject }, [reason]);
    return { outcome: "held: daily limit", itemId: id };
  }
  const { id, skipped, kept } = await store({ ...base, status: "pending" }, files);
  if (!body.trim() && !kept) {
    const reason = "There was nothing in it to read: no text and no PDF or image attached.";
    await (await getDb()).update(schema.intakeItems).set({ status: "ignored", reason }).where(eq(schema.intakeItems.id, id));
    await notifySender({ id, fromAddress: sender, subject: base.subject }, [...skipped, reason]);
    return { outcome: "ignored: empty", itemId: id };
  }
  if (skipped.length) await notifySender({ id, fromAddress: sender, subject: base.subject }, skipped);
  return { outcome: "stored", itemId: id };
}

/** Pasted on the Inbox page by a signed-in family member. */
export async function receivePaste(user: User, body: string, note: string, files: InboundFile[]): Promise<{ ok: true; itemId: string; skipped: string[] } | { ok: false; error: string }> {
  body = body.replace(/\r\n?/g, "\n");
  if (!body.trim() && !files.length) return { ok: false, error: "Paste the email, or attach a file." };
  if (await overDailyLimit(user.householdId)) return { ok: false, error: `That's ${DAILY_LIMIT} today. Try again tomorrow.` };
  const firstLine = body.trim().split("\n").find((l) => /^subject:/i.test(l.trim()));
  const { id: itemId, skipped, kept } = await store(
    {
      householdId: user.householdId,
      userId: user.id,
      source: "paste",
      fromAddress: user.email,
      subject: (firstLine?.replace(/^subject:\s*/i, "") ?? files[0]?.filename ?? body.trim().split("\n")[0] ?? "").trim().slice(0, 300),
      body: body.slice(0, MAX_BODY),
      note: note.slice(0, 2000),
      status: "pending",
    },
    files,
  );
  if (!body.trim() && !kept) {
    await (await getDb()).update(schema.intakeItems).set({ status: "ignored", reason: "None of the files could be read." }).where(eq(schema.intakeItems.id, itemId));
  }
  return { ok: true, itemId, skipped };
}

/** What a reader needs besides the email: the household's schools and open tasks. */
export async function householdContext(householdId: string) {
  const db = await getDb();
  const [schools, tasks, members] = await Promise.all([
    db.query.schools.findMany({ where: eq(schema.schools.householdId, householdId) }),
    db.query.tasks.findMany({ where: and(eq(schema.tasks.householdId, householdId), eq(schema.tasks.done, false)) }),
    db.query.users.findMany({ where: eq(schema.users.householdId, householdId) }),
  ]);
  return {
    members: members.map((m) => ({ name: m.name, role: m.role, email: m.email })),
    schools: schools.map((s) => ({ id: s.id, name: s.name, program: s.program, state: s.state, status: s.status })),
    openTasks: tasks.map((t) => ({ id: t.id, schoolId: t.schoolId, title: t.title, dueDate: t.dueDate })),
  };
}

const STATUS_WORD: Record<string, string> = {
  considering: "Considering", applying: "Applying", applied: "Applied", admitted: "Admitted",
  waitlisted: "Waitlisted", denied: "Denied", committed: "Committed",
};

/**
 * Carries out the actions for one pending item, in one transaction. Everything is checked
 * against the item's household; anything that doesn't fit is skipped and noted. Returns the
 * list of changes (also saved on the item).
 */
export async function applyIntake(itemId: string, input: unknown, processedBy: "ai" | "session"): Promise<{ ok: true; applied: string[] } | { ok: false; error: string }> {
  const parsed = IntakeActionsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const { summary, actions } = parsed.data;

  const db = await getDb();
  const item = await db.query.intakeItems.findFirst({ where: eq(schema.intakeItems.id, itemId) });
  if (!item) return { ok: false, error: "no such item" };
  if (item.status !== "pending" && item.status !== "processing" && item.status !== "failed") {
    return { ok: false, error: `item is ${item.status}` };
  }
  const hid = item.householdId;
  const actor = item.userId;
  const applied: string[] = [];
  const created: string[] = [];

  await db.transaction(async (tx) => {
    const schools = await tx.query.schools.findMany({ where: eq(schema.schools.householdId, hid) });
    const byId = new Map(schools.map((s) => [s.id, s]));
    const refs = new Map<string, string>(); // create_school ref -> school id
    const resolve = (ref: string | null) => (ref ? (refs.get(ref) ?? (byId.has(ref) ? ref : null)) : null);
    const nameOf = (id: string) => byId.get(id)?.name ?? "a school";
    const stamp = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" });

    for (const a of actions) {
      switch (a.type) {
        case "create_school": {
          const same = schools.find((s) => s.name.toLowerCase() === a.name.trim().toLowerCase());
          if (same) {
            refs.set(a.ref, same.id);
            break;
          }
          const id = crypto.randomUUID();
          const row = {
            id, householdId: hid, name: a.name.trim().slice(0, 120), program: a.program.trim().slice(0, 120),
            status: a.status, addedById: actor, updatedById: actor, researchStatus: "pending" as const,
          };
          await tx.insert(schema.schools).values(row);
          byId.set(id, { ...row, city: "", state: "", website: "", notes: "" } as (typeof schools)[number]);
          refs.set(a.ref, id);
          created.push(id);
          applied.push(`Added ${row.name} to the school list (${STATUS_WORD[a.status]})`);
          break;
        }
        case "set_status": {
          const id = resolve(a.school);
          if (!id) { applied.push(`Skipped a status change: unknown school`); break; }
          const before = byId.get(id)!.status;
          if (before === a.status) break;
          await tx.update(schema.schools).set({ status: a.status, updatedById: actor, updatedAt: new Date() }).where(eq(schema.schools.id, id));
          byId.get(id)!.status = a.status;
          applied.push(`${nameOf(id)}: status ${STATUS_WORD[before]} → ${STATUS_WORD[a.status]}`);
          break;
        }
        case "add_award": {
          const id = resolve(a.school);
          const amount = Math.round(a.annualAmount);
          const years = Math.min(6, Math.max(1, Math.round(a.years)));
          if (!id || !(amount > 0 && amount <= 200_000) || !a.name.trim()) { applied.push(`Skipped an award: ${!id ? "unknown school" : "amount or name missing"}`); break; }
          const name = a.name.trim().slice(0, 120);
          const existing = await tx.query.awards.findMany({ where: eq(schema.awards.schoolId, id) });
          if (existing.some((x) => x.name.toLowerCase() === name.toLowerCase() && x.annualAmount === amount)) {
            applied.push(`${nameOf(id)}: ${name} was already recorded`);
            break;
          }
          // Same kind and amount under another name is the same award seen again (e.g. "merit
          // scholarship" in the admission letter, "Merit Scholar" on the award letter): rename it
          // to the more specific name instead of counting it twice.
          const same = existing.find((x) => x.kind === a.kind && x.annualAmount === amount);
          if (same) {
            await tx
              .update(schema.awards)
              .set({ name, years, notes: [same.notes, a.notes].filter(Boolean).join(" · ").slice(0, 1000) })
              .where(eq(schema.awards.id, same.id));
            applied.push(`${nameOf(id)}: "${same.name}" ($${amount.toLocaleString("en-US")}/yr) is the same award, now named "${name}"`);
            break;
          }
          await tx.insert(schema.awards).values({
            id: crypto.randomUUID(), householdId: hid, schoolId: id, kind: a.kind, name,
            annualAmount: amount, years, notes: a.notes.slice(0, 1000), addedById: actor,
          });
          applied.push(`${nameOf(id)}: added ${name} ($${amount.toLocaleString("en-US")}/yr, ${years} yr)`);
          break;
        }
        case "add_task": {
          const id = a.school ? resolve(a.school) : null;
          if (a.school && !id) { applied.push(`Skipped a to-do: unknown school`); break; }
          const title = a.title.trim().slice(0, 200);
          const dupe = await tx.query.tasks.findFirst({
            where: and(eq(schema.tasks.householdId, hid), eq(schema.tasks.done, false), sql`lower(${schema.tasks.title}) = ${title.toLowerCase()}`, id ? eq(schema.tasks.schoolId, id) : sql`${schema.tasks.schoolId} is null`),
          });
          if (dupe || !title) break;
          await tx.insert(schema.tasks).values({
            id: crypto.randomUUID(), householdId: hid, schoolId: id, title, detail: a.detail.slice(0, 2000),
            dueDate: a.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(a.dueDate) ? a.dueDate : null,
            owner: a.owner, category: a.category, url: a.url && /^https?:\/\//.test(a.url) ? a.url : "", source: "email", createdById: actor,
          });
          applied.push(`${id ? `${nameOf(id)}: ` : ""}new to-do "${title}"${a.dueDate ? ` due ${a.dueDate}` : ""}`);
          break;
        }
        case "complete_task": {
          const t = await tx.query.tasks.findFirst({ where: and(eq(schema.tasks.id, a.taskId), eq(schema.tasks.householdId, hid), eq(schema.tasks.done, false)) });
          if (!t) break;
          await tx.update(schema.tasks).set({ done: true, doneById: actor, doneAt: new Date() }).where(eq(schema.tasks.id, t.id));
          applied.push(`${t.schoolId ? `${nameOf(t.schoolId)}: ` : ""}checked off "${t.title}"`);
          break;
        }
        case "add_note": {
          const id = resolve(a.school);
          if (!id || !a.text.trim()) break;
          const s = byId.get(id)!;
          const line = `${stamp} (from "${item.subject || "an email"}"): ${a.text.trim()}`;
          const notes = (s.notes ? `${s.notes}\n\n${line}` : line).slice(-5000);
          await tx.update(schema.schools).set({ notes, updatedById: actor, updatedAt: new Date() }).where(eq(schema.schools.id, id));
          s.notes = notes;
          applied.push(`${nameOf(id)}: added a note`);
          break;
        }
      }
    }

    await tx
      .update(schema.intakeItems)
      .set({
        status: applied.length ? "applied" : "ignored",
        reason: applied.length ? "" : "Nothing in it to update.",
        summary: summary.slice(0, 1000),
        actions: parsed.data,
        applied,
        processedBy,
        processedAt: new Date(),
      })
      .where(eq(schema.intakeItems.id, itemId));
  });

  if (created.length) scheduleEnrichment(created);
  return { ok: true, applied };
}

export async function ignoreIntake(itemId: string, reason: string, householdId?: string): Promise<boolean> {
  const db = await getDb();
  const rows = await db
    .update(schema.intakeItems)
    .set({ status: "ignored", reason: reason.slice(0, 500), processedAt: new Date() })
    .where(and(eq(schema.intakeItems.id, itemId), householdId ? eq(schema.intakeItems.householdId, householdId) : sql`true`))
    .returning({ id: schema.intakeItems.id });
  return rows.length > 0;
}

export type { IntakeItem, IntakeActions };

// ---------------------------------------------------------------------------
// Lessons: how the reader learns from each email

const MAX_LESSONS = 30;

/** Lessons for one household's reads: its own plus the global ones, newest first. */
export async function lessonsFor(householdId: string) {
  const db = await getDb();
  return db.query.intakeLessons.findMany({
    where: sql`${schema.intakeLessons.householdId} is null or ${schema.intakeLessons.householdId} = ${householdId}`,
    orderBy: (l, { desc }) => [desc(l.createdAt)],
    limit: MAX_LESSONS,
  });
}

export async function addLesson(values: { householdId: string | null; itemId?: string | null; text: string; createdById?: string | null; source: "family" | "review" }) {
  const text = values.text.trim().replace(/\s+/g, " ").slice(0, 500);
  if (!text) return null;
  const db = await getDb();
  const id = crypto.randomUUID();
  await db.insert(schema.intakeLessons).values({ id, ...values, itemId: values.itemId ?? null, createdById: values.createdById ?? null, text });
  return id;
}
