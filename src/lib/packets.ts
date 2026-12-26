import "server-only";
import crypto from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { usesCssProfile } from "./aid-catalog";
import { saveAidStatus } from "./aid-status";
import { getLetter, getSender, type LetterText } from "./appeal-letter";
import type { Sender } from "./appeal-letter-schema";
import { buildPacketPdf, type PacketFile } from "./appeal-packet-pdf";
import { docTitle, listFiles, logFiles, openFile, type FileMeta } from "./file-vault";
import { HEALTH_DOCS, MAX_BODY, fillName, letterKind, openBlanks, parsePages, splitParagraphs, type LetterKind, type PacketDoc, type PacketKind } from "./packet-schema";
import { DISMISSED, isTracked } from "./scholarship-status";

// Packets (/aid/special-circumstances/packets): a letter worded for one school or scholarship, the documents a parent picks
// for it, and one PDF. The last step of Special circumstances, but it needs no case, and nothing here
// is read by the AI. Parents only (every caller checks); never in the change log.

type Actor = { id: string; householdId: string };
export type PacketRow = typeof schema.aidPackets.$inferSelect;

// ---- the shared letters ----

const DEFAULT_SUBJECT: Record<LetterKind, string> = { school: "Request for a special circumstances review", scholarship: "Financial need statement" };

export async function sharedLetters(householdId: string): Promise<Record<LetterKind, { subject: string; body: string }>> {
  const db = await getDb();
  const rows = await db.query.sharedLetters.findMany({ where: eq(schema.sharedLetters.householdId, householdId) });
  const of = (kind: LetterKind) => {
    const r = rows.find((x) => x.kind === kind);
    return { subject: r?.subject || DEFAULT_SUBJECT[kind], body: r?.body ?? "" };
  };
  return { school: of("school"), scholarship: of("scholarship") };
}

const cleanBody = (s: string) => splitParagraphs(s).join("\n\n").slice(0, MAX_BODY);

export async function saveSharedLetter(householdId: string, kind: LetterKind, input: { subject: string; body: string }): Promise<void> {
  const db = await getDb();
  const set = { subject: input.subject.trim().slice(0, 200), body: cleanBody(input.body), updatedAt: new Date() };
  await db.insert(schema.sharedLetters).values({ householdId, kind, ...set }).onConflictDoUpdate({ target: [schema.sharedLetters.householdId, schema.sharedLetters.kind], set });
}

/** The letter drafted in Special circumstances, without its per-school requests, as a place to start. */
export async function draftedLetter(householdId: string): Promise<{ subject: string; body: string } | null> {
  const row = await getLetter(householdId);
  if (!row) return null;
  return { subject: row.data.subject, body: [row.data.opening, ...row.data.body, row.data.closing].filter((p) => p.trim()).join("\n\n") };
}

// ---- packets ----

/** Who a packet could be for: schools still in play and scholarships not set aside, less the ones that have one. */
export async function packetTargets(householdId: string) {
  const db = await getDb();
  const [schools, scholarships, packets] = await Promise.all([
    db.query.schools.findMany({ where: eq(schema.schools.householdId, householdId), orderBy: [asc(schema.schools.name)] }),
    db.query.scholarships.findMany({ where: eq(schema.scholarships.householdId, householdId), orderBy: [asc(schema.scholarships.name)] }),
    db.query.aidPackets.findMany({ where: eq(schema.aidPackets.householdId, householdId) }),
  ]);
  const taken = new Set(packets.flatMap((p) => [p.schoolId, p.scholarshipId]));
  const open = scholarships.filter((s) => !DISMISSED.includes(s.status) && s.status !== "not_selected" && !taken.has(s.id));
  const pick = (s: (typeof scholarships)[number]) => ({ id: s.id, name: s.name });
  return {
    schools: schools.filter((s) => s.status !== "denied" && !taken.has(s.id)).map((s) => ({ id: s.id, name: s.name })),
    tracked: open.filter((s) => isTracked(s.status)).map(pick),
    needBased: open.filter((s) => !isTracked(s.status) && s.needBased).map(pick),
    otherScholarships: open.filter((s) => !isTracked(s.status) && !s.needBased).map(pick),
  };
}

/** Starts a packet (or returns the one there already is). It starts with no documents: nothing goes out that wasn't picked. */
export async function createPacket(me: Actor, kind: PacketKind, target: string): Promise<string | null> {
  const db = await getDb();
  const hh = me.householdId;
  const base = { id: crypto.randomUUID(), householdId: hh, kind, updatedById: me.id };
  if (kind === "other") {
    const name = target.trim().slice(0, 160);
    if (!name) return null;
    await db.insert(schema.aidPackets).values({ ...base, name });
    return base.id;
  }
  if (kind === "school") {
    const school = await db.query.schools.findFirst({ where: and(eq(schema.schools.id, target), eq(schema.schools.householdId, hh)) });
    if (!school) return null;
    await db.insert(schema.aidPackets).values({ ...base, schoolId: school.id }).onConflictDoNothing();
    return (await db.query.aidPackets.findFirst({ where: and(eq(schema.aidPackets.householdId, hh), eq(schema.aidPackets.schoolId, school.id)) }))?.id ?? null;
  }
  const s = await db.query.scholarships.findFirst({ where: and(eq(schema.scholarships.id, target), eq(schema.scholarships.householdId, hh)) });
  if (!s) return null;
  // most scholarship essays are the student's own words
  await db.insert(schema.aidPackets).values({ ...base, scholarshipId: s.id, voice: "student" }).onConflictDoNothing();
  return (await db.query.aidPackets.findFirst({ where: and(eq(schema.aidPackets.householdId, hh), eq(schema.aidPackets.scholarshipId, s.id)) }))?.id ?? null;
}

export async function deletePacket(householdId: string, id: string): Promise<void> {
  const db = await getDb();
  await db.delete(schema.aidPackets).where(and(eq(schema.aidPackets.id, id), eq(schema.aidPackets.householdId, householdId)));
}

export type PacketInput = {
  subject: string;
  greeting: string;
  body: string;
  voice: string;
  withLetter: boolean;
  documents: unknown;
  charLimit: string;
  pageLimit: string;
  notes: string;
};

export async function savePacket(me: Actor, id: string, input: PacketInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = await getDb();
  const packet = await db.query.aidPackets.findFirst({ where: and(eq(schema.aidPackets.id, id), eq(schema.aidPackets.householdId, me.householdId)) });
  if (!packet) return { ok: false, error: "That packet is gone." };
  const [shared, files] = await Promise.all([sharedLetters(me.householdId), listFiles(me.householdId)]);
  const documents: PacketDoc[] = [];
  for (const d of Array.isArray(input.documents) ? (input.documents as Partial<PacketDoc>[]) : []) {
    const f = files.find((x) => x.id === d?.fileId);
    if (!f || documents.some((x) => x.fileId === f.id)) continue;
    const pages = String(d.pages ?? "").trim().slice(0, 100);
    if (pages && (f.pages == null || !parsePages(pages, f.pages))) return { ok: false, error: `${docTitle(f)}: "${pages}" doesn't match its ${f.pages ?? "?"} page${f.pages === 1 ? "" : "s"}. Write it like 1-2 or 1, 3.` };
    documents.push({ fileId: f.id, pages });
  }
  const limit = (v: string, max: number) => {
    const n = Math.floor(Number(v));
    return v.trim() && Number.isFinite(n) && n > 0 ? Math.min(n, max) : null;
  };
  const base = shared[letterKind(packet.kind)];
  const body = cleanBody(input.body);
  const subject = input.subject.trim().slice(0, 200);
  await db
    .update(schema.aidPackets)
    .set({
      // the same words as the shared letter means it still follows the shared letter
      body: !body || body === base.body ? null : body,
      subject: !subject || subject === base.subject ? null : subject,
      greeting: input.greeting.trim().slice(0, 200),
      voice: input.voice === "student" ? "student" : "parents",
      withLetter: input.withLetter,
      documents,
      charLimit: limit(input.charLimit, MAX_BODY),
      pageLimit: limit(input.pageLimit, 500),
      notes: input.notes.trim().slice(0, 4000),
      updatedById: me.id,
      updatedAt: new Date(),
    })
    .where(and(eq(schema.aidPackets.id, id), eq(schema.aidPackets.householdId, me.householdId)));
  return { ok: true };
}

/** Records when it went out, on Financial aid too when it's a school's. null = not sent after all. */
export async function markPacketSent(me: Actor, id: string, on: string | null): Promise<void> {
  const db = await getDb();
  const [p] = await db.update(schema.aidPackets).set({ sentOn: on }).where(and(eq(schema.aidPackets.id, id), eq(schema.aidPackets.householdId, me.householdId))).returning();
  if (!p?.schoolId) return;
  const status = await db.query.aidStatus.findFirst({ where: eq(schema.aidStatus.schoolId, p.schoolId) });
  if (status?.appealStatus !== "decided") await saveAidStatus(me.householdId, me.id, p.schoolId, on ? { appealStatus: "sent", appealSentOn: on } : { appealStatus: "not_started", appealSentOn: "" });
}

// ---- one packet, ready to show or print ----

export type PacketView = {
  row: PacketRow;
  name: string; // who it's for
  letter: { subject: string; body: string; greeting: string; tailored: boolean };
  shared: { subject: string; body: string };
  sender: Sender;
  studentId: string;
  documents: { file: FileMeta; title: string; pages: string; count: number | null; health: boolean }[];
  about: { label: string; value: string }[]; // what we know about this reader, to word the letter by
  link: { label: string; url: string } | null;
  problems: string[];
  notes: string[];
};

export const usualGreeting = (k: PacketKind) => (k === "school" ? "To the Financial Aid Office:" : "To the Selection Committee:");
const safeUrl = (u: string | null | undefined) => (u && /^https?:\/\//i.test(u) ? u : null);

type Loaded = {
  shared: Awaited<ReturnType<typeof sharedLetters>>;
  sender: Sender;
  files: FileMeta[];
  schools: (typeof schema.schools.$inferSelect)[];
  scholarships: (typeof schema.scholarships.$inferSelect)[];
  statuses: (typeof schema.aidStatus.$inferSelect)[];
};

function view(row: PacketRow, all: Loaded): PacketView {
  const school = all.schools.find((s) => s.id === row.schoolId);
  const scholarship = all.scholarships.find((s) => s.id === row.scholarshipId);
  const name = school?.name ?? scholarship?.name ?? row.name;
  const base = all.shared[letterKind(row.kind)];
  const letter = { subject: row.subject ?? base.subject, body: row.body ?? base.body, greeting: row.greeting || usualGreeting(row.kind), tailored: row.body !== null || row.subject !== null };
  const documents = row.documents.flatMap((d) => {
    const file = all.files.find((f) => f.id === d.fileId);
    if (!file) return []; // deleted since
    const picked = file.pages == null ? null : parsePages(d.pages, file.pages);
    return [{ file, title: docTitle(file), pages: d.pages, count: picked?.length ?? null, health: HEALTH_DOCS.includes(file.docType) }];
  });
  const studentId = school ? (all.statuses.find((s) => s.schoolId === school.id)?.studentId ?? "") : "";

  const problems: string[] = [];
  const notes: string[] = [];
  if (row.withLetter) {
    if (!letter.body) problems.push("The letter is empty. Write the shared letter, or this packet's own.");
    const blanks = openBlanks(`${letter.subject}\n${letter.greeting}\n${letter.body}`);
    if (blanks.length) problems.push(`Still to fill in: ${blanks.slice(0, 4).join("; ")}${blanks.length > 4 ? "…" : ""}.`);
    if (!(row.voice === "student" ? all.sender.student : all.sender.signers)) problems.push("Add who is signing, under Letters.");
    if (row.kind === "school" && !all.sender.address) problems.push("Add your address, under Letters.");
    const chars = fillName(letter.body, name).length;
    if (row.charLimit && chars > row.charLimit) problems.push(`The letter is ${(chars - row.charLimit).toLocaleString("en-US")} characters over the ${row.charLimit.toLocaleString("en-US")} limit.`);
  } else if (!documents.length) problems.push("Nothing in it yet: no letter and no documents.");
  const unchecked = documents.filter((d) => !d.file.numbersCovered);
  if (unchecked.length) problems.push(`Check that Social Security and account numbers are blacked out: ${unchecked.map((d) => d.title).join(", ")}. Then tick it under Documents.`);
  const bad = documents.filter((d) => !(d.file.contentType === "application/pdf" || d.file.contentType === "image/png" || d.file.contentType === "image/jpeg") || (d.file.contentType === "application/pdf" && d.file.pages == null));
  if (bad.length) problems.push(`Can't be merged into a packet: ${bad.map((d) => d.title).join(", ")}. Upload it again as a PDF without a password.`);
  const pages = documents.reduce((t, d) => t + (d.count ?? 0), 0);
  if (row.pageLimit && pages > row.pageLimit) problems.push(`${pages} pages of documents, over the ${row.pageLimit}-page limit.`);
  const health = documents.filter((d) => d.health);
  if (health.length && row.kind !== "school") notes.push(`This has health papers in it (${health.map((d) => d.title).join(", ")}). Few scholarships ask for them, and volunteers may read them. The letter can say it on its own.`);
  if (row.kind === "school" && !studentId) notes.push("Add the student's ID at this school if you have it. Offices file by it.");

  const about: PacketView["about"] = [];
  const add = (label: string, value: string | null | undefined) => value?.trim() && about.push({ label, value: value.trim() });
  if (school) {
    const aid = school.profile?.financialAid;
    add("Aid forms", aid?.formsRequired.join(", "));
    if (aid?.formsRequired.length) add("What it counts", usesCssProfile(aid.formsRequired) ? "It uses the CSS Profile, so it sees your home, savings and business, and can act on them." : "FAFSA only. It never sees your home's value, so leave that out.");
    add("From its research", aid?.notes);
  }
  if (scholarship) {
    add("From", scholarship.provider);
    add("Deadline", scholarship.deadline);
    add("Who it's for", scholarship.eligibility);
    add("It asks for", scholarship.requirements.join("; "));
    if (!scholarship.needBased) add("Need", "It isn't marked as need-based. Check that it wants a need statement at all.");
  }
  const url = safeUrl(school ? school.profile?.financialAid.aidUrl : scholarship?.url);
  return { row, name, letter, shared: base, sender: all.sender, studentId, documents, about, link: url ? { label: school ? "Aid office page" : "Scholarship page", url } : null, problems, notes };
}

async function load(householdId: string): Promise<Loaded> {
  const db = await getDb();
  const [shared, sender, files, schools, scholarships, statuses] = await Promise.all([
    sharedLetters(householdId),
    getSender(householdId),
    listFiles(householdId),
    db.query.schools.findMany({ where: eq(schema.schools.householdId, householdId) }),
    db.query.scholarships.findMany({ where: eq(schema.scholarships.householdId, householdId) }),
    db.query.aidStatus.findMany({ where: eq(schema.aidStatus.householdId, householdId) }),
  ]);
  return { shared, sender, files, schools, scholarships, statuses };
}

export async function loadPackets(householdId: string): Promise<PacketView[]> {
  const db = await getDb();
  const [rows, all] = await Promise.all([db.query.aidPackets.findMany({ where: eq(schema.aidPackets.householdId, householdId), orderBy: [asc(schema.aidPackets.createdAt)] }), load(householdId)]);
  return rows.map((r) => view(r, all));
}

export async function loadPacket(householdId: string, id: string): Promise<{ packet: PacketView; files: FileMeta[] } | null> {
  const db = await getDb();
  const row = await db.query.aidPackets.findFirst({ where: and(eq(schema.aidPackets.id, id), eq(schema.aidPackets.householdId, householdId)) });
  if (!row) return null;
  const all = await load(householdId);
  return { packet: view(row, all), files: all.files };
}

/** How many packets there are and how many went out, for the step bar and the Financial aid page. */
export async function packetProgress(householdId: string): Promise<{ total: number; sent: number }> {
  const db = await getDb();
  const rows = await db.select({ sentOn: schema.aidPackets.sentOn }).from(schema.aidPackets).where(eq(schema.aidPackets.householdId, householdId));
  return { total: rows.length, sent: rows.filter((r) => r.sentOn).length };
}

const longDate = (d: Date) => d.toLocaleDateString("en-US", { timeZone: "America/Chicago", year: "numeric", month: "long", day: "numeric" });

/** The letter as printed: the parent's words, with the date, addresses, signature and enclosure list around them. */
export function letterText(p: PacketView, withEnclosures: boolean, on = new Date()): LetterText {
  const s = p.sender;
  const student = p.row.voice === "student";
  const signers = (student ? s.student : s.signers) || "[[your name]]";
  const lines = (xs: (string | undefined)[]) => xs.map((x) => (x ?? "").trim()).filter(Boolean);
  return {
    date: longDate(on),
    // the phone and email on file are the parents'
    from: lines([signers, ...(s.address ?? "").split("\n"), ...(student ? [] : [s.phone, s.email])]),
    to: p.row.kind === "school" ? ["Office of Financial Aid", p.name] : [p.name],
    re: [`Re: ${fillName(p.letter.subject, p.name)}`, ...(student ? [] : [`Student: ${s.student || "[[student's name]]"}${p.studentId ? `, ID ${p.studentId}` : ""}`])],
    greeting: fillName(p.letter.greeting, p.name),
    paragraphs: splitParagraphs(fillName(p.letter.body, p.name)),
    signoff: "Sincerely,",
    signers: [signers],
    enclosures: withEnclosures ? [...new Set(p.documents.map((d) => d.title))] : [],
  };
}

/** Builds the PDF on the spot, from decrypted copies held only in memory. Nothing is saved. */
export async function packetPdf(me: Actor, id: string, letterOnly: boolean): Promise<{ bytes: Uint8Array; name: string } | null> {
  const found = await loadPacket(me.householdId, id);
  if (!found) return null;
  const p = found.packet;
  const letter = letterOnly || p.row.withLetter ? letterText(p, !letterOnly) : null;
  const files: PacketFile[] = [];
  if (!letterOnly) {
    for (const d of p.documents) {
      const f = await openFile(me.householdId, d.file.id);
      if (!f) continue;
      // pages that no longer fit the file must not fall back to sending all of it
      const only = d.pages && f.pages != null ? (parsePages(d.pages, f.pages) ?? []) : undefined;
      files.push({ filename: f.filename, contentType: f.contentType, data: f.data, label: d.title, only });
    }
    await logFiles(me.householdId, "packet", files.map((f) => f.label), { userId: me.id, detail: p.name });
  }
  if (letter ? !letter.paragraphs.length && !files.length : !files.length) return null;
  const { bytes } = await buildPacketPdf({ school: p.name, title: fillName(p.letter.subject, p.name), letter, snapshot: null, files });
  return { bytes, name: `${letterOnly ? "Letter" : "Packet"} - ${p.name}` };
}
