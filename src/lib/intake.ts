import "server-only";
import crypto from "node:crypto";
import { and, eq, gt, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { IntakeItem, User } from "@/db/schema";
import { scheduleEnrichment } from "./enrich";
import { appUrl } from "./auth";
import { intakeDoneEmail, intakeNoticeEmail, sendMail, type LinkResult } from "./email";
import { shortDate } from "./format";
import { IntakeActionsSchema, type IntakeActions } from "./intake-schema";
import { matchAward } from "./awards";
import { logChanges, type ChangeEntry } from "./history";
import { scheduleOutlookRefresh } from "./outlook-refresh";
import type { ChangeSource } from "@/db/enums";
import { findListed, linksIn, listedAt, missingForList, urlKey, withoutLinks, MAX_PER_LINK } from "./scholarship-links";
import { matchScholarships } from "./scholarships";

// Email intake. Two ways in:
//   - email to an INTAKE_ADDRESSES address (SendGrid Inbound Parse posts it to /api/intake/<INTAKE_TOKEN>)
//   - paste on the Inbox page (signed in, so the sender is known)
// Links the sender typed themselves are read as scholarships to add (src/lib/scholarship-links.ts).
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

/**
 * Every address intake takes mail for (INTAKE_ADDRESS, comma-separated; the Inbox shows the first).
 * SendGrid passes on mail for any name at in.keepyourkidneys.com, so this is where "intake@" is
 * decided: mail to any other name there is dropped. A second address can keep an old one working
 * through a move.
 */
export const INTAKE_ADDRESSES = (process.env.INTAKE_ADDRESS || "intake@in.keepyourkidneys.com")
  .split(",")
  .map((a) => a.trim().toLowerCase())
  .filter(Boolean);
export const INTAKE_ADDRESS = INTAKE_ADDRESSES[0];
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

/**
 * Replies to an emailed item once it's been read: what changed, what was already on file, and
 * new to-dos with no date (they get no reminders). Only for items that came by email; a paste is
 * answered on the Inbox page. Never throws.
 */
export async function confirmIntake(
  item: Pick<IntakeItem, "id" | "source" | "fromAddress" | "subject" | "messageId">,
  r: { summary: string; applied: string[]; already: string[]; unread?: string[]; links?: LinkResult[]; fitFor?: string; undated: number },
): Promise<void> {
  if (item.source !== "email" || !item.fromAddress) return;
  const link = `${appUrl()}/inbox#item-${item.id}`;
  try {
    await sendMail(
      intakeDoneEmail({ to: item.fromAddress, aboutSubject: item.subject, messageId: item.messageId, itemLink: link, ...r }),
      link,
    );
  } catch (err) {
    console.error(`[intake] couldn't email ${item.fromAddress} what was done with ${item.id}`, err);
  }
}

/**
 * What the sender wrote themselves: the paste form's note, what's above a forward, or the whole
 * email when nothing is forwarded in it (they typed it).
 */
export function familyWords(item: Pick<IntakeItem, "source" | "body" | "note">): string {
  if (item.source !== "email") return item.note;
  return FORWARD_MARKER.test(item.body) ? splitForward(item.body).note : item.body;
}

/**
 * Links the sender typed themselves, which are read as scholarships to add. Links inside a
 * forwarded email are never opened: only the family decides which pages get read. A paste that is
 * nothing but links counts as the sender's own list.
 */
export function familyLinks(item: Pick<IntakeItem, "source" | "body" | "note">): string[] {
  const pasted = item.source === "paste" && withoutLinks(item.body).length < 40 ? item.body : "";
  return linksIn(`${familyWords(item)}\n${pasted}`);
}

/** The Message-ID header (e.g. "<CAF...@mail.gmail.com>") from Inbound Parse's raw headers, or "". */
export function messageIdIn(headers: string | null | undefined): string {
  const m = (headers ?? "").match(/^message-id:\s*(<[^<>\s]{3,250}>)/im);
  return m ? m[1] : "";
}

async function store(
  values: Omit<typeof schema.intakeItems.$inferInsert, "id">,
  files: InboundFile[],
): Promise<{ id: string; skipped: string[]; kept: number; duplicateOf: { receivedAt: Date } | null }> {
  const db = await getDb();
  const id = crypto.randomUUID();
  const { keep, skipped } = sortFiles(files);
  const fingerprint = fingerprintOf(values.body ?? "", keep, values.note ?? "");
  // The same email or PDF sent again: keep a record, but don't read it twice.
  const earlier = await earlierWithSameContent(values.householdId, fingerprint);
  if (earlier && values.status === "pending") {
    const when = earlier.receivedAt.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/Chicago" });
    await db.insert(schema.intakeItems).values({
      id, ...values, body: "", status: "duplicate", fingerprint: "",
      reason: `Everything in this was already received ${when} ("${earlier.subject || "no subject"}"), so it wasn't read again and nothing was counted twice.`,
      notices: skipped,
    });
    return { id, skipped, kept: 0, duplicateOf: { receivedAt: earlier.receivedAt } };
  }
  await db.insert(schema.intakeItems).values({ id, ...values, notices: skipped, fingerprint });
  if (keep.length) {
    await db.insert(schema.intakeAttachments).values(
      keep.map((f) => ({ id: crypto.randomUUID(), itemId: id, filename: f.filename, contentType: f.contentType, size: f.data.length, data: f.data })),
    );
  }
  return { id, skipped, kept: keep.length, duplicateOf: null };
}

/**
 * Content keys for spotting the same email twice: one for the text ("t:<hash>") and one per
 * attachment ("f:<hash>"), joined by spaces. Forwarding adds a "Fwd:" line and the forwarder's
 * signature, so the text is taken from the first forwarded-message marker on when there is one,
 * ignoring whitespace and case; very short text (a "see attached") gets no key.
 */
function fingerprintOf(body: string, files: InboundFile[], note = ""): string {
  const { note: above, forwarded } = splitForward(body);
  const text = forwarded.toLowerCase().replace(/\s+/g, " ").trim();
  const keys = files.map((f) => `f:${crypto.createHash("sha256").update(f.data).digest("hex")}`);
  if (text.length >= 80) keys.unshift(`t:${crypto.createHash("sha256").update(text).digest("hex")}`);
  // What the sender wrote themselves is content too: the same email sent again with something new
  // to say about it ("the portal now shows a $5,900 grant") is read, not dropped as a repeat.
  const said = `${note}\n${above}`.replace(/^\s*sent from my .*$/gim, "").toLowerCase().replace(/\s+/g, " ").trim();
  if (said.length >= 12) keys.push(`n:${crypto.createHash("sha256").update(said).digest("hex")}`);
  return [...new Set(keys)].join(" ");
}

const FORWARD_MARKER = /-{5,}\s*Forwarded message\s*-{5,}|^From: .+$/im;

/**
 * Splits an emailed body at the first forwarded-message marker: what the sender wrote above it
 * (their own words) and the forwarded email. With no marker, or nothing above it, it's all one
 * message and note is "".
 */
export function splitForward(body: string): { note: string; forwarded: string } {
  const marker = body.search(FORWARD_MARKER);
  if (marker <= 0) return { note: "", forwarded: body };
  return { note: body.slice(0, marker).replace(/Begin forwarded message:\s*$/i, "").trim(), forwarded: body.slice(marker) };
}

/** An earlier item that already had every piece of this content, if any. */
async function earlierWithSameContent(householdId: string, fingerprint: string) {
  if (!fingerprint) return undefined;
  const keys = fingerprint.split(" ");
  const db = await getDb();
  const earlier = await db.query.intakeItems.findMany({
    where: and(eq(schema.intakeItems.householdId, householdId), inArray(schema.intakeItems.status, ["pending", "processing", "applied", "ignored"])),
    orderBy: (t, { asc }) => [asc(t.receivedAt)],
  });
  const seen = new Set(earlier.flatMap((e) => (e.fingerprint ? e.fingerprint.split(" ") : [])));
  if (!keys.every((k) => seen.has(k))) return undefined;
  // point at the earliest item that shares any of it
  return earlier.find((e) => e.fingerprint && keys.some((k) => e.fingerprint.split(" ").includes(k)));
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
  if (!recipients.some((r) => INTAKE_ADDRESSES.includes(r))) return { outcome: "not addressed to the intake address" };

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
    messageId: messageIdIn(f.headers),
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
  const { id, skipped, kept, duplicateOf } = await store({ ...base, status: "pending" }, files);
  if (duplicateOf) {
    const row = await (await getDb()).query.intakeItems.findFirst({ where: eq(schema.intakeItems.id, id) });
    await notifySender({ id, fromAddress: sender, subject: base.subject }, [row?.reason ?? "This was already received."]);
    return { outcome: "duplicate", itemId: id };
  }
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
export async function receivePaste(user: User, body: string, note: string, files: InboundFile[]): Promise<{ ok: true; itemId: string; skipped: string[]; duplicate: string | null } | { ok: false; error: string }> {
  body = body.replace(/\r\n?/g, "\n");
  if (!body.trim() && !files.length) return { ok: false, error: "Paste the email, or attach a file." };
  if (await overDailyLimit(user.householdId)) return { ok: false, error: `That's ${DAILY_LIMIT} today. Try again tomorrow.` };
  const firstLine = body.trim().split("\n").find((l) => /^subject:/i.test(l.trim()));
  const { id: itemId, skipped, kept, duplicateOf } = await store(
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
  if (duplicateOf) {
    const row = await (await getDb()).query.intakeItems.findFirst({ where: eq(schema.intakeItems.id, itemId) });
    return { ok: true, itemId, skipped, duplicate: row?.reason ?? "This was already received." };
  }
  if (!body.trim() && !kept) {
    await (await getDb()).update(schema.intakeItems).set({ status: "ignored", reason: "None of the files could be read." }).where(eq(schema.intakeItems.id, itemId));
  }
  return { ok: true, itemId, skipped, duplicate: null };
}

/** What a reader needs besides the email: the household's schools and open tasks. */
export async function householdContext(householdId: string) {
  const db = await getDb();
  const [schools, tasks, members, awards] = await Promise.all([
    db.query.schools.findMany({ where: eq(schema.schools.householdId, householdId) }),
    db.query.tasks.findMany({ where: and(eq(schema.tasks.householdId, householdId), eq(schema.tasks.done, false)) }),
    db.query.users.findMany({ where: eq(schema.users.householdId, householdId) }),
    db.query.awards.findMany({ where: eq(schema.awards.householdId, householdId) }),
  ]);
  return {
    members: members.map((m) => ({ name: m.name, role: m.role, email: m.email })),
    schools: schools.map((s) => ({
      id: s.id, name: s.name, program: s.program, state: s.state, status: s.status,
      costPerYear: s.profile?.facts.costOfAttendance ?? null,
      awards: awards.filter((a) => a.schoolId === s.id).map((a) => ({ id: a.id, name: a.name, kind: a.kind, annualAmount: a.annualAmount, years: a.years })),
    })),
    openTasks: tasks.map((t) => ({ id: t.id, schoolId: t.schoolId, title: t.title, dueDate: t.dueDate })),
  };
}

const STATUS_WORD: Record<string, string> = {
  considering: "Considering", applying: "Applying", applied: "Applied", admitted: "Admitted",
  waitlisted: "Waitlisted", denied: "Denied", committed: "Committed",
};

const money = (n: number) => `$${n.toLocaleString("en-US")}`;

export type ApplyResult = { ok: true; applied: string[]; duplicates: string[]; unread: string[] } | { ok: false; error: string };

const FIT_WORDS: Record<string, string> = { strong: "a strong fit", possible: "a possible fit", unlikely: "probably not a fit" };
const listWords = (w: string[]) => (w.length > 1 ? `${w.slice(0, -1).join(", ")} or ${w[w.length - 1]}` : (w[0] ?? ""));
/** A link as shown in a reply: no scheme, no query, not too long. */
const showLink = (link: string) => {
  const short = link.trim().replace(/^https?:\/\/(www\.)?/i, "").replace(/[?#].*$/, "").replace(/\/$/, "");
  return short.length > 70 ? `${short.slice(0, 67)}…` : short;
};

/**
 * Carries out the actions for one item, in one transaction, and logs every change to the school's
 * history. Everything is checked against the item's household; anything that doesn't fit is
 * skipped and noted. Anything already recorded is reported as a duplicate, never added again, and
 * the sender is told by email. With amend (a reviewer fixing a reading), the item must already be
 * read and the changes are added to its list.
 */
export async function applyIntake(itemId: string, input: unknown, processedBy: "ai" | "session", opts: { amend?: boolean } = {}): Promise<ApplyResult> {
  const parsed = IntakeActionsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  const { summary, actions } = parsed.data;

  const db = await getDb();
  const item = await db.query.intakeItems.findFirst({ where: eq(schema.intakeItems.id, itemId) });
  if (!item) return { ok: false, error: "no such item" };
  const openStatuses = ["pending", "processing", "failed"];
  if (opts.amend ? !["applied", "ignored"].includes(item.status) : !openStatuses.includes(item.status)) {
    return { ok: false, error: `item is ${item.status}` };
  }
  const hid = item.householdId;
  const actor = item.userId;
  // Removing something takes the family's own word: a note with the email, a message they typed
  // themselves, or a reviewer. A forwarded email with nothing said above it can't remove anything.
  const familySaid = processedBy === "session" || Boolean(opts.amend) || familyWords(item).trim().length > 0;
  const source: ChangeSource = opts.amend ? "review" : item.source;
  const applied: string[] = [];
  const duplicates: string[] = [];
  const unread: string[] = []; // links that couldn't be figured out, each with why
  const created: string[] = [];
  // scholarships added from links: which line reports each, and the new row in every family that got it
  const added: { line: number; ids: Map<string, string> }[] = [];
  // One row per link for the reply's table: what it is, what happened, and (filled in after the
  // fit check) how it fits the student. Their lines are kept out of the reply's bullet lists.
  const links: (LinkResult & { id?: string })[] = [];
  const linkLines = new Set<string>();
  const aboutLink = (line: string, r: LinkResult & { id?: string }) => {
    linkLines.add(line);
    links.push(r);
  };
  let undated = 0; // new to-dos without a due date: they get no reminders, so the reply says so
  const students = await db.query.users.findMany({ where: and(eq(schema.users.householdId, hid), eq(schema.users.role, "student")) });
  const studentName = students.length === 1 ? students[0].name.trim().split(/\s+/)[0] : "";
  const forWhom = { student: `for ${studentName || "the student"}`, parent: "for parents", both: "for the family" } as const;
  const log: ChangeEntry[] = [];
  const addedNow = new Set<string>(); // awards created by this letter: never matched against each other

  await db.transaction(async (tx) => {
    const schools = await tx.query.schools.findMany({ where: eq(schema.schools.householdId, hid) });
    const byId = new Map(schools.map((s) => [s.id, s]));
    const refs = new Map<string, string>(); // create_school ref -> school id
    const resolve = (ref: string | null) => (ref ? (refs.get(ref) ?? (byId.has(ref) ? ref : null)) : null);
    const nameOf = (id: string) => byId.get(id)?.name ?? "a school";
    const stamp = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
    const entry = (schoolId: string | null, e: Omit<ChangeEntry, "householdId" | "schoolId" | "schoolName" | "source" | "itemId" | "userId">) =>
      log.push({ householdId: hid, schoolId, schoolName: schoolId ? nameOf(schoolId) : "", source, itemId, userId: opts.amend ? null : actor, ...e });

    // the sender's scholarship list, loaded when a link action needs it
    type Listed = { id: string; name: string; provider: string; url: string };
    let mine: Listed[] | null = null;
    const listed = async () =>
      (mine ??= await tx
        .select({ id: schema.scholarships.id, name: schema.scholarships.name, provider: schema.scholarships.provider, url: schema.scholarships.url })
        .from(schema.scholarships)
        .where(eq(schema.scholarships.householdId, hid)));
    const perLink = new Map<string, number>();
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });

    for (const a of actions) {
      switch (a.type) {
        case "add_scholarship": {
          const f = a.scholarship;
          const missing = missingForList(f);
          if (missing.length) {
            const why = `The page doesn't say ${listWords(missing)}.`;
            unread.push(`Couldn't figure out ${showLink(a.link)}. ${why}`);
            aboutLink(unread[unread.length - 1], { link: showLink(a.link), name: f.name.trim(), outcome: "not_added", why });
            break;
          }
          const name = f.name.trim().slice(0, 200);
          const provider = f.provider.trim().slice(0, 200);
          // The official page is the link they sent, or one on the same website; never somewhere else.
          const sentHost = urlKey(a.link).split(/[/?]/)[0];
          const url = sentHost && urlKey(f.url).split(/[/?]/)[0] === sentHost ? f.url.trim() : sentHost ? a.link.trim() : "";
          const mineNow = await listed();
          const same = findListed(mineNow, { name, provider, url });
          if (same) {
            duplicates.push(`"${name}" is already on the scholarship list${same.name.trim().toLowerCase() === name.toLowerCase() ? "" : ` as "${same.name}"`}, so it wasn't added again.`);
            aboutLink(duplicates[duplicates.length - 1], { link: showLink(a.link), name: same.name, outcome: "already", why: "", id: same.id });
            break;
          }
          const n = (perLink.get(urlKey(a.link)) ?? 0) + 1;
          perLink.set(urlKey(a.link), n);
          if (n > MAX_PER_LINK) {
            const why = `At most ${MAX_PER_LINK} scholarships are taken from one page. Send this one's own link.`;
            unread.push(`${showLink(a.link)}: "${name}" was not added. ${why}`);
            aboutLink(unread[unread.length - 1], { link: showLink(a.link), name, outcome: "not_added", why });
            break;
          }
          const deadline = f.deadline && /^\d{4}-\d{2}-\d{2}$/.test(f.deadline) ? f.deadline : null;
          const facts = {
            name, provider, url, amountText: f.amountText.trim().slice(0, 200),
            amountMin: f.amountMin == null ? null : Math.round(f.amountMin), amountMax: f.amountMax == null ? null : Math.round(f.amountMax),
            renewable: f.renewable, deadline, deadlineNote: f.deadlineNote.slice(0, 400), level: f.level, region: f.region.slice(0, 120),
            eligibility: f.eligibility.slice(0, 2000), requirements: f.requirements.slice(0, 20), meritBased: f.meritBased, needBased: f.needBased,
            fields: f.fields.slice(0, 20), restrictions: f.restrictions.slice(0, 20),
          };
          // Tied to one college: the sender's family only. Anything else goes on every family's list
          // (the facts; status, fit and notes stay each family's own), skipping a family that has it.
          const oneCollege = f.level === "school";
          const has = new Set(
            (
              await tx
                .select({ h: schema.scholarships.householdId })
                .from(schema.scholarships)
                .where(and(sql`lower(${schema.scholarships.name}) = ${name.toLowerCase()}`, sql`lower(${schema.scholarships.provider}) = ${provider.toLowerCase()}`))
            ).map((r) => r.h),
          );
          const families = oneCollege ? [hid] : (await tx.select({ id: schema.households.id }).from(schema.households)).map((h) => h.id);
          const ids = new Map<string, string>();
          for (const h of families) if (!has.has(h)) ids.set(h, crypto.randomUUID());
          if (!ids.has(hid)) ids.set(hid, crypto.randomUUID());
          await tx.insert(schema.scholarships).values([...ids].map(([householdId, id]) => ({ id, householdId, ...facts })));
          const sid = ids.get(hid)!;
          mineNow.push({ id: sid, name, provider, url });
          const due = deadline ? `due ${shortDate(deadline)}${deadline < today ? ", already passed" : ""}` : facts.deadlineNote || "no deadline posted";
          added.push({ line: applied.length, ids });
          links.push({ link: showLink(a.link), name, outcome: "added", why: oneCollege ? "It's for one college, so it's only on your family's list." : "", id: sid });
          applied.push(`Scholarships: added "${name}" from ${provider} (${facts.amountText}; ${due})${oneCollege ? ". It's for one college, so it's only on your family's list" : ""}`);
          entry(null, { entity: "scholarship", entityId: sid, summary: `Scholarship added from a link: ${name} (${provider})`, after: { ...facts, link: a.link } });
          break;
        }
        case "skip_link": {
          const at = listedAt(await listed(), a.link);
          if (at.length) {
            duplicates.push(`${showLink(a.link)} is already on the scholarship list as ${at.slice(0, 3).map((x) => `"${x.name}"`).join(", ")}.`);
            linkLines.add(duplicates[duplicates.length - 1]);
            for (const x of at.slice(0, MAX_PER_LINK)) links.push({ link: showLink(a.link), name: x.name, outcome: "already", why: "", id: x.id });
          } else {
            const why = a.reason.trim().slice(0, 400) || "No reason was given.";
            unread.push(`Couldn't figure out ${showLink(a.link)}. ${why}`);
            aboutLink(unread[unread.length - 1], { link: showLink(a.link), name: "", outcome: "not_added", why });
          }
          break;
        }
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
          entry(id, { entity: "school", entityId: id, summary: `Added to the list (${STATUS_WORD[a.status]})`, after: { name: row.name, status: a.status } });
          break;
        }
        case "set_status": {
          const id = resolve(a.school);
          if (!id) { applied.push(`Skipped a status change: unknown school`); break; }
          const before = byId.get(id)!.status;
          if (before === a.status) { duplicates.push(`${nameOf(id)} was already marked ${STATUS_WORD[a.status]}.`); break; }
          await tx.update(schema.schools).set({ status: a.status, updatedById: actor, updatedAt: new Date() }).where(eq(schema.schools.id, id));
          byId.get(id)!.status = a.status;
          applied.push(`${nameOf(id)}: status ${STATUS_WORD[before]} → ${STATUS_WORD[a.status]}`);
          entry(id, { entity: "school", entityId: id, summary: `Status ${STATUS_WORD[before]} → ${STATUS_WORD[a.status]}`, before: { status: before }, after: { status: a.status, evidence: a.evidence } });
          break;
        }
        case "add_award": {
          const id = resolve(a.school);
          const amount = Math.round(a.annualAmount);
          const years = Math.min(6, Math.max(1, Math.round(a.years)));
          if (!id || !(amount > 0 && amount <= 200_000) || !a.name.trim()) { applied.push(`Skipped an award: ${!id ? "unknown school" : "amount or name missing"}`); break; }
          const name = a.name.trim().slice(0, 120);
          const school = byId.get(id)!;
          // A yearly amount bigger than the whole yearly cost is almost certainly a multi-year total.
          const cost = school.profile?.facts.costOfAttendance ?? null;
          if (cost && amount > cost) {
            duplicates.push(`${nameOf(id)}: "${name}" was not added. ${money(amount)} a year is more than the school's whole yearly cost (${money(cost)}), so it's probably a total for several years. Add the yearly amount on the school page.`);
            break;
          }
          const existing = (await tx.query.awards.findMany({ where: eq(schema.awards.schoolId, id) })).filter((x) => !addedNow.has(x.id));
          const match = matchAward(existing, { name, kind: a.kind, annualAmount: amount }, school.name);
          if (match.kind === "same") {
            duplicates.push(`${nameOf(id)}: ${name} (${money(amount)}/yr) was already recorded, so it wasn't counted again.`);
            break;
          }
          if (match.kind === "likely") {
            duplicates.push(`${nameOf(id)}: "${name}" (${money(amount)}/yr) was not added. It looks like "${match.award.name}", already recorded at the same amount, so it wasn't counted twice. If it's a separate award, add it on the school page.`);
            break;
          }
          if (match.kind === "rename") {
            const old = existing.find((x) => x.id === match.award.id)!;
            const notes = [old.notes, a.notes].filter(Boolean).join(" · ").slice(0, 1000);
            await tx.update(schema.awards).set({ name, years, notes }).where(eq(schema.awards.id, old.id));
            duplicates.push(`${nameOf(id)}: "${name}" (${money(amount)}/yr) is the same award as "${old.name}", already recorded. It wasn't counted again; it's now called "${name}".`);
            applied.push(`${nameOf(id)}: "${old.name}" is now named "${name}" (same ${money(amount)}/yr, not counted twice)`);
            entry(id, { entity: "award", entityId: old.id, summary: `Award "${old.name}" renamed to "${name}" (same ${money(amount)}/yr)`, before: { name: old.name, years: old.years, notes: old.notes }, after: { name, years, notes } });
            break;
          }
          if (match.kind === "change") {
            const old = existing.find((x) => x.id === match.award.id)!;
            await tx.update(schema.awards).set({ name, kind: a.kind, annualAmount: amount, years, notes: a.notes.slice(0, 1000) || old.notes }).where(eq(schema.awards.id, old.id));
            duplicates.push(`${nameOf(id)}: "${old.name}" was already recorded at ${money(old.annualAmount)}/yr. This says ${money(amount)}/yr, so it was updated, not added twice. The old amount is in the school's history.`);
            applied.push(`${nameOf(id)}: ${name} changed ${money(old.annualAmount)} → ${money(amount)}/yr`);
            entry(id, { entity: "award", entityId: old.id, summary: `Award "${name}" changed ${money(old.annualAmount)} → ${money(amount)}/yr`, before: { name: old.name, kind: old.kind, annualAmount: old.annualAmount, years: old.years }, after: { name, kind: a.kind, annualAmount: amount, years } });
            break;
          }
          const awardId = crypto.randomUUID();
          addedNow.add(awardId);
          await tx.insert(schema.awards).values({
            id: awardId, householdId: hid, schoolId: id, kind: a.kind, name,
            annualAmount: amount, years, notes: a.notes.slice(0, 1000), addedById: actor,
          });
          applied.push(`${nameOf(id)}: added ${name} (${money(amount)}/yr, ${years} yr)`);
          entry(id, { entity: "award", entityId: awardId, summary: `Award added: ${name}, ${money(amount)}/yr for ${years} yr (${a.kind.replace("_", "-")})`, after: { name, kind: a.kind, annualAmount: amount, years, notes: a.notes } });
          break;
        }
        case "update_award": {
          const old = await tx.query.awards.findFirst({ where: and(eq(schema.awards.id, a.awardId), eq(schema.awards.householdId, hid)) });
          if (!old) { applied.push(`Skipped an award change: no such award`); break; }
          const school = byId.get(old.schoolId);
          const next = {
            name: a.name?.trim().slice(0, 120) || old.name,
            kind: a.kind ?? old.kind,
            annualAmount: a.annualAmount == null ? old.annualAmount : Math.round(a.annualAmount),
            years: a.years == null ? old.years : Math.min(6, Math.max(1, Math.round(a.years))),
            notes: a.notes == null ? old.notes : a.notes.slice(0, 1000),
          };
          if (!(next.annualAmount > 0 && next.annualAmount <= 200_000)) { applied.push(`Skipped an award change: amount missing`); break; }
          const cost = school?.profile?.facts.costOfAttendance ?? null;
          if (cost && next.annualAmount > cost) {
            duplicates.push(`${nameOf(old.schoolId)}: "${old.name}" was not changed. ${money(next.annualAmount)} a year is more than the school's whole yearly cost (${money(cost)}), so it's probably a total for several years.`);
            break;
          }
          const was = { name: old.name, kind: old.kind, annualAmount: old.annualAmount, years: old.years, notes: old.notes };
          const diff = [
            next.annualAmount !== old.annualAmount ? `${money(old.annualAmount)} → ${money(next.annualAmount)}/yr` : "",
            next.years !== old.years ? `${old.years} → ${next.years} yr` : "",
            next.name !== old.name ? `renamed from "${old.name}"` : "",
            next.kind !== old.kind ? `now ${next.kind.replace("_", "-")}` : "",
            next.notes !== old.notes ? "notes updated" : "",
          ].filter(Boolean);
          if (!diff.length) { duplicates.push(`${nameOf(old.schoolId)}: ${old.name} already reads that way.`); break; }
          await tx.update(schema.awards).set(next).where(eq(schema.awards.id, old.id));
          applied.push(`${nameOf(old.schoolId)}: ${next.name} corrected (${diff.join(", ")})`);
          entry(old.schoolId, { entity: "award", entityId: old.id, summary: `Award "${next.name}" corrected: ${diff.join(", ")}`, before: was, after: { ...next, evidence: a.evidence } });
          break;
        }
        case "remove_award": {
          const old = await tx.query.awards.findFirst({ where: and(eq(schema.awards.id, a.awardId), eq(schema.awards.householdId, hid)) });
          if (!old) { applied.push(`Skipped removing an award: no such award`); break; }
          if (!familySaid) { duplicates.push(`${nameOf(old.schoolId)}: ${old.name} was not removed. Removing something takes a line from you above the forward saying so.`); break; }
          await tx.delete(schema.awards).where(eq(schema.awards.id, old.id));
          applied.push(`${nameOf(old.schoolId)}: removed ${old.name} (${money(old.annualAmount)}/yr)`);
          entry(old.schoolId, { entity: "award", entityId: old.id, summary: `Award removed: ${old.name}, ${money(old.annualAmount)}/yr`, before: { name: old.name, kind: old.kind, annualAmount: old.annualAmount, years: old.years, notes: old.notes }, after: { removed: true, reason: a.reason } });
          break;
        }
        case "set_cost": {
          const id = resolve(a.school);
          const cost = Math.round(a.annualCost);
          if (!id || !(cost >= 1000 && cost <= 200_000)) { applied.push(`Skipped a cost change: ${!id ? "unknown school" : "amount missing"}`); break; }
          const s = byId.get(id)!;
          const note = a.note.trim().slice(0, 300) || `Reported by the family, ${stamp}`;
          if (!s.profile) {
            // No researched profile to hold it yet: keep the number where the family will see it.
            const line = `${stamp}: yearly cost ${money(cost)} (${note}). Not used in Outlook until the school's research finishes; send it again then.`;
            const notes = (s.notes ? `${s.notes}\n\n${line}` : line).slice(-5000);
            await tx.update(schema.schools).set({ notes, updatedById: actor, updatedAt: new Date() }).where(eq(schema.schools.id, id));
            s.notes = notes;
            applied.push(`${nameOf(id)}: noted a yearly cost of ${money(cost)} (not in Outlook yet: the school's research isn't done)`);
            entry(id, { entity: "school", entityId: id, summary: `Note added: yearly cost ${money(cost)} (${note})` });
            break;
          }
          const before = s.profile.facts.costOfAttendance;
          const beforeNote = s.profile.facts.costOfAttendanceNote;
          if (before === cost) { duplicates.push(`${nameOf(id)}: the yearly cost was already ${money(cost)}.`); break; }
          const profile = { ...s.profile, facts: { ...s.profile.facts, costOfAttendance: cost, costOfAttendanceNote: note, costFromFamily: true } };
          await tx.update(schema.schools).set({ profile, updatedById: actor, updatedAt: new Date() }).where(eq(schema.schools.id, id));
          s.profile = profile;
          applied.push(`${nameOf(id)}: yearly cost ${before ? `${money(before)} → ` : "set to "}${money(cost)}`);
          entry(id, { entity: "profile", entityId: id, summary: `Yearly cost ${before ? `${money(before)} → ` : "set to "}${money(cost)} (${note})`, before: { costOfAttendance: before, costOfAttendanceNote: beforeNote }, after: { costOfAttendance: cost, costOfAttendanceNote: note } });
          break;
        }
        case "update_task": {
          const t = await tx.query.tasks.findFirst({ where: and(eq(schema.tasks.id, a.taskId), eq(schema.tasks.householdId, hid)) });
          if (!t) { applied.push(`Skipped a to-do change: no such to-do`); break; }
          const next = {
            title: a.title?.trim().slice(0, 200) || t.title,
            dueDate: a.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(a.dueDate) ? a.dueDate : t.dueDate,
            owner: a.owner ?? t.owner,
          };
          const diff = [
            next.dueDate !== t.dueDate ? `due ${t.dueDate ? `${shortDate(t.dueDate)} → ` : ""}${shortDate(next.dueDate!)}` : "",
            next.title !== t.title ? `now "${next.title}"` : "",
            next.owner !== t.owner ? `now ${forWhom[next.owner]}` : "",
          ].filter(Boolean);
          const where = t.schoolId ? `${nameOf(t.schoolId)}: ` : "";
          if (!diff.length) { duplicates.push(`${where}the to-do "${t.title}" already reads that way.`); break; }
          await tx.update(schema.tasks).set(next).where(eq(schema.tasks.id, t.id));
          applied.push(`${where}to-do "${t.title}" changed (${diff.join(", ")})`);
          entry(t.schoolId, { entity: "task", entityId: t.id, summary: `To-do "${t.title}" changed: ${diff.join(", ")}`, before: { title: t.title, dueDate: t.dueDate, owner: t.owner }, after: { ...next, evidence: a.evidence } });
          break;
        }
        case "remove_task": {
          const t = await tx.query.tasks.findFirst({ where: and(eq(schema.tasks.id, a.taskId), eq(schema.tasks.householdId, hid)) });
          if (!t) { applied.push(`Skipped removing a to-do: no such to-do`); break; }
          const where = t.schoolId ? `${nameOf(t.schoolId)}: ` : "";
          if (!familySaid) { duplicates.push(`${where}the to-do "${t.title}" was not removed. Removing something takes a line from you above the forward saying so.`); break; }
          await tx.delete(schema.tasks).where(eq(schema.tasks.id, t.id));
          applied.push(`${where}removed the to-do "${t.title}"`);
          entry(t.schoolId, { entity: "task", entityId: t.id, summary: `To-do removed: ${t.title}`, before: { title: t.title, detail: t.detail, dueDate: t.dueDate, owner: t.owner, category: t.category, url: t.url, done: t.done }, after: { removed: true, reason: a.reason } });
          break;
        }
        case "add_task": {
          const id = a.school ? resolve(a.school) : null;
          if (a.school && !id) { applied.push(`Skipped a to-do: unknown school`); break; }
          const title = a.title.trim().slice(0, 200);
          if (!title) break;
          const dupe = await tx.query.tasks.findFirst({
            where: and(eq(schema.tasks.householdId, hid), sql`lower(${schema.tasks.title}) = ${title.toLowerCase()}`, id ? eq(schema.tasks.schoolId, id) : sql`${schema.tasks.schoolId} is null`),
          });
          if (dupe) { duplicates.push(`${id ? `${nameOf(id)}: ` : ""}the to-do "${title}" was already on the game plan.`); break; }
          const taskId = crypto.randomUUID();
          const dueDate = a.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(a.dueDate) ? a.dueDate : null;
          await tx.insert(schema.tasks).values({
            id: taskId, householdId: hid, schoolId: id, title, detail: a.detail.slice(0, 2000), dueDate,
            owner: a.owner, category: a.category, url: a.url && /^https?:\/\//.test(a.url) ? a.url : "", source: "email", createdById: actor,
          });
          if (!dueDate) undated++;
          applied.push(`${id ? `${nameOf(id)}: ` : ""}new to-do ${forWhom[a.owner]}, "${title}" (${dueDate ? `due ${shortDate(dueDate)}` : "no due date yet"})`);
          entry(id, { entity: "task", entityId: taskId, summary: `To-do added: ${title}${dueDate ? ` (due ${dueDate})` : ""}`, after: { title, dueDate, owner: a.owner } });
          break;
        }
        case "complete_task": {
          const t = await tx.query.tasks.findFirst({ where: and(eq(schema.tasks.id, a.taskId), eq(schema.tasks.householdId, hid)) });
          if (!t) break;
          if (t.done) { duplicates.push(`"${t.title}" was already checked off.`); break; }
          await tx.update(schema.tasks).set({ done: true, doneById: actor, doneAt: new Date() }).where(eq(schema.tasks.id, t.id));
          applied.push(`${t.schoolId ? `${nameOf(t.schoolId)}: ` : ""}checked off "${t.title}"`);
          entry(t.schoolId, { entity: "task", entityId: t.id, summary: `Checked off: ${t.title}`, before: { done: false }, after: { done: true, evidence: a.evidence } });
          break;
        }
        case "add_contact": {
          const id = resolve(a.school);
          const name = a.name.trim().slice(0, 120);
          if (!id || !name) break;
          const email = (a.email ?? "").trim().toLowerCase().slice(0, 200);
          const known = await tx.query.contacts.findMany({ where: eq(schema.contacts.schoolId, id) });
          const same = known.find((c) => (email && c.email.toLowerCase() === email) || c.name.toLowerCase() === name.toLowerCase());
          const heard = item.receivedAt;
          if (same) {
            await tx
              .update(schema.contacts)
              .set({
                title: same.title || a.title.slice(0, 160),
                email: same.email || email,
                phone: same.phone || (a.phone ?? "").slice(0, 60),
                lastHeardAt: same.lastHeardAt && same.lastHeardAt > heard ? same.lastHeardAt : heard,
                updatedAt: new Date(),
              })
              .where(eq(schema.contacts.id, same.id));
            break;
          }
          const contactId = crypto.randomUUID();
          await tx.insert(schema.contacts).values({
            id: contactId, householdId: hid, schoolId: id, kind: /office|center|admissions$|aid$/i.test(name) && !a.title ? "office" : "person",
            name, title: a.title.slice(0, 160), role: a.role, email, phone: (a.phone ?? "").slice(0, 60), contactFor: a.contactFor.slice(0, 300),
            source: "email", itemId, lastHeardAt: heard, createdById: actor,
          });
          applied.push(`${nameOf(id)}: added ${name}${a.title ? ` (${a.title})` : ""} to the people list`);
          entry(id, { entity: "contact", entityId: contactId, summary: `Contact added from an email: ${name}${a.title ? `, ${a.title}` : ""}`, after: { name, title: a.title, email } });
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
          entry(id, { entity: "school", entityId: id, summary: `Note added: ${a.text.trim().slice(0, 300)}` });
          break;
        }
      }
    }

    await logChanges(log, tx);
    const lines = opts.amend ? [...(item.applied ?? []), ...applied.map((l) => `Review: ${l}`)] : applied;
    const notices = [...item.notices, ...[...duplicates, ...unread].filter((d) => !item.notices.includes(d))];
    await tx
      .update(schema.intakeItems)
      .set(
        opts.amend
          ? { applied: lines, notices, status: lines.length ? "applied" : item.status }
          : {
              status: applied.length ? "applied" : "ignored",
              reason: applied.length ? "" : unread.length ? "A link in it couldn't be figured out." : duplicates.length ? "Everything in it was already recorded." : "Nothing in it to update.",
              // a link that couldn't be read can be sent again (the page may load next time)
              ...(unread.length ? { fingerprint: "" } : {}),
              summary: summary.slice(0, 1000),
              actions: parsed.data,
              applied: lines,
              notices,
              processedBy,
              processedAt: new Date(),
            },
      )
      .where(eq(schema.intakeItems.id, itemId));
  });

  if (created.length) scheduleEnrichment(created);
  // Awards, cost or a decision changed at a school: its part of the aid outlook is rewritten to match.
  const touched = new Map<string, string[]>();
  for (const e of log) {
    if (e.schoolId && (e.entity === "award" || e.entity === "profile" || /^Status /.test(e.summary))) touched.set(e.schoolId, [...(touched.get(e.schoolId) ?? []), e.summary]);
  }
  for (const [schoolId, what] of touched) scheduleOutlookRefresh(hid, [schoolId], what.join("; "));
  // New scholarships are checked against each family's student. The sender's own comes first, so
  // the reply can say how it fits; the other families' run afterwards.
  const linkIds = links.flatMap((l) => (l.id ? [l.id] : []));
  if (linkIds.length) {
    try {
      // ones just added, and ones already listed that were never checked against the student
      const known = await db.query.scholarships.findMany({ where: inArray(schema.scholarships.id, linkIds) });
      const unchecked = known.filter((r) => r.fit === "unknown").map((r) => r.id);
      if (unchecked.length) await matchScholarships(hid, unchecked);
      const rows = unchecked.length ? await db.query.scholarships.findMany({ where: inArray(schema.scholarships.id, linkIds) }) : known;
      for (const l of links) {
        const row = rows.find((r) => r.id === l.id);
        if (!row) continue;
        l.giver = row.provider;
        l.amount = row.amountText;
        l.due = row.deadline ? `due ${shortDate(row.deadline)}${row.deadline < new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" }) ? " (passed)" : ""}` : row.deadlineNote || "no deadline posted";
        l.fit = row.fit;
        l.fitReason = row.fitReason;
        l.href = `${appUrl()}/scholarships?show=all#s-${row.id}`;
      }
      for (const x of added) {
        const row = rows.find((r) => r.id === x.ids.get(hid));
        if (row && FIT_WORDS[row.fit]) applied[x.line] += `. For ${studentName || "your student"} it looks like ${FIT_WORDS[row.fit]}${row.fitReason ? `: ${row.fitReason.replace(/\.$/, "")}` : ""}`;
      }
      if (!opts.amend && added.length) await db.update(schema.intakeItems).set({ applied }).where(eq(schema.intakeItems.id, itemId));
    } catch (err) {
      console.error(`[intake] fit check for ${itemId}`, err);
    }
    const others = new Map<string, string[]>();
    for (const x of added) for (const [h, id] of x.ids) if (h !== hid) others.set(h, [...(others.get(h) ?? []), id]);
    void (async () => {
      for (const [h, ids] of others) await matchScholarships(h, ids).catch((err) => console.error(`[intake] fit check for household ${h}`, err));
    })();
  }
  if (!opts.amend && item.source === "email") {
    const addedLines = new Set(added.map((x) => x.line));
    await confirmIntake(item, {
      summary,
      applied: links.length ? applied.filter((_, i) => !addedLines.has(i)) : applied,
      already: duplicates.filter((d) => !linkLines.has(d)),
      unread: unread.filter((u) => !linkLines.has(u)),
      links,
      fitFor: studentName,
      undated,
    });
  } else if (duplicates.length || unread.length) {
    await notifySender(item, [
      ...duplicates,
      ...unread,
      ...(applied.length ? [`Everything else in it was applied (${applied.length} change${applied.length > 1 ? "s" : ""}); see the Inbox.`] : []),
    ]);
  }
  return { ok: true, applied, duplicates, unread };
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

/**
 * One-time catch-up for items read before history and fingerprints existed: give them a
 * fingerprint (so a re-send is recognized) and copy their applied changes into the change log.
 * Safe to run on every start; it only touches items that still need it.
 */
export async function backfillIntake(): Promise<void> {
  const db = await getDb();
  const items = await db.query.intakeItems.findMany({ where: inArray(schema.intakeItems.status, ["applied", "ignored", "pending"]) });
  for (const it of items) {
    if (!it.fingerprint || !/^[tf]:/.test(it.fingerprint)) {
      const files = await db.query.intakeAttachments.findMany({ where: eq(schema.intakeAttachments.itemId, it.id) });
      const fp = fingerprintOf(it.body, files.map((f) => ({ filename: f.filename, contentType: f.contentType, data: f.data })));
      if (fp) await db.update(schema.intakeItems).set({ fingerprint: fp }).where(eq(schema.intakeItems.id, it.id));
    }
    if (it.status === "applied" && it.applied?.length) {
      const logged = await db.query.changeLog.findFirst({ where: eq(schema.changeLog.itemId, it.id) });
      if (logged) continue;
      const schools = await db.query.schools.findMany({ where: eq(schema.schools.householdId, it.householdId) });
      await logChanges(
        it.applied.map((line) => {
          const school = schools.find((sc) => line.startsWith(`${sc.name}: `) || line.includes(` ${sc.name} `));
          return {
            householdId: it.householdId,
            schoolId: school?.id ?? null,
            schoolName: school?.name ?? "",
            entity: /award|scholarship|grant|loan|\$/i.test(line) ? ("award" as const) : /to-do|checked off/i.test(line) ? ("task" as const) : ("school" as const),
            entityId: school?.id ?? it.id,
            summary: school ? line.slice(school.name.length + 2) : line,
            source: it.source,
            itemId: it.id,
            userId: it.userId,
          };
        }),
      );
      // keep the original time order
      if (it.processedAt) await db.update(schema.changeLog).set({ createdAt: it.processedAt }).where(eq(schema.changeLog.itemId, it.id));
    }
  }
}
