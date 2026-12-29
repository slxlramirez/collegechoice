import "server-only";
import crypto from "node:crypto";
import { PDFDocument, PDFDict, PDFName } from "pdf-lib";
import { and, asc, count, desc, eq, isNotNull, lte, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { proofDef } from "./aid-catalog";
import { appUrl } from "./auth";
import { documentsExpiringEmail, sendMail } from "./email";
import { todayIso } from "./format";
import { PACKET_TYPES } from "./packet-schema";

// The only way in or out for the family's documents (appeal_files): tax forms, W-2s, medical letters.
//
// - Encrypted at rest (AES-256-GCM) with FILES_KEY, which lives in the server's env file and never in
//   the database, so a copy of the database or a nightly backup can't be read without it. Each file is
//   bound to its id and family: ciphertext moved to another row doesn't open.
// - Packet-only files never reach a reader. filesForReading() and fileForReview() are the only ways
//   the AI and a review session get bytes, and both leave them out.
// - Deleted by themselves: a year after upload unless a parent changes it, and only after an email.
// - Every open, packet, read and deletion is written to file_events for the parents to see.
//
// This doesn't protect against someone who controls the running server: it has to hold the key to
// build a packet. Losing FILES_KEY loses the files.

export const MAX_FILES = 30;
export const MAX_FILE_BYTES = 15 * 1024 * 1024;
const ANY_TYPES: readonly string[] = [...PACKET_TYPES, "image/webp", "text/plain"];
const KEEP_DAYS = 365;
const NOTICE_DAYS = 14;

type FileRow = typeof schema.appealFiles.$inferSelect;
export type OpenFile = Omit<FileRow, "sealed">;
type Actor = { id: string; householdId: string };

// ---- encryption ----

/** 32 bytes from FILES_KEY (64 hex characters), or null when it isn't set up. Development has a fixed one. */
function filesKey(): Buffer | null {
  const hex = (process.env.FILES_KEY ?? "").trim();
  if (/^[0-9a-f]{64}$/i.test(hex)) return Buffer.from(hex, "hex");
  if (hex) throw new Error("FILES_KEY must be 64 hex characters (openssl rand -hex 32)");
  return process.env.NODE_ENV === "production" ? null : crypto.createHash("sha256").update("local development only").digest();
}

export const vaultReady = () => {
  try {
    return filesKey() !== null;
  } catch {
    return false;
  }
};

const aad = (f: { id: string; householdId: string }) => Buffer.from(`${f.householdId}/${f.id}`);

/** version (1) | iv (12) | tag (16) | ciphertext */
export function seal(f: { id: string; householdId: string }, plain: Buffer, key = filesKey()): Buffer {
  if (!key) throw new Error("FILES_KEY isn't set");
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(aad(f));
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([Buffer.from([1]), iv, c.getAuthTag(), body]);
}

export function unseal(f: { id: string; householdId: string }, sealed: Buffer, key = filesKey()): Buffer {
  if (!key) throw new Error("FILES_KEY isn't set");
  if (sealed[0] !== 1) throw new Error("unknown file format");
  const d = crypto.createDecipheriv("aes-256-gcm", key, sealed.subarray(1, 13), { authTagLength: 16 });
  d.setAAD(aad(f));
  d.setAuthTag(sealed.subarray(13, 29));
  return Buffer.concat([d.update(sealed.subarray(29)), d.final()]);
}

function open(row: FileRow): OpenFile {
  const { sealed, ...rest } = row;
  return sealed ? { ...rest, data: unseal(row, Buffer.from(row.data)) } : rest;
}

// ---- the record of who touched what ----

export type FileAction = (typeof schema.fileEvents.$inferInsert)["action"];

export async function logFiles(householdId: string, action: FileAction, names: string[], o: { userId?: string | null; detail?: string } = {}): Promise<void> {
  if (!names.length) return;
  const db = await getDb();
  await db.insert(schema.fileEvents).values(names.map((what) => ({ id: crypto.randomUUID(), householdId, action, what, detail: o.detail ?? "", userId: o.userId ?? null })));
}

export async function recentFileEvents(householdId: string, limit = 30) {
  const db = await getDb();
  return db
    .select({ id: schema.fileEvents.id, what: schema.fileEvents.what, action: schema.fileEvents.action, detail: schema.fileEvents.detail, at: schema.fileEvents.at, by: schema.users.name })
    .from(schema.fileEvents)
    .leftJoin(schema.users, eq(schema.users.id, schema.fileEvents.userId))
    .where(eq(schema.fileEvents.householdId, householdId))
    .orderBy(desc(schema.fileEvents.at))
    .limit(limit);
}

// ---- storing ----

export const docTitle = (f: { title: string; docType: string; filename: string }) => f.title || (f.docType !== "other" ? proofDef(f.docType)?.label : "") || f.filename;

export const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

function looksLike(type: string, b: Buffer): boolean {
  if (type === "application/pdf") return b.subarray(0, 1024).includes("%PDF-");
  if (type === "image/png") return b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (type === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8;
  if (type === "image/webp") return b.subarray(8, 12).toString("latin1") === "WEBP";
  return true;
}

/** Shapes drawn on top of a PDF page. A "blacked out" number under one is still in the file. */
const COVERS = ["Square", "Circle", "Polygon", "Line", "Ink", "Highlight", "Stamp", "FreeText"];

async function inspectPdf(b: Buffer): Promise<{ pages: number; drawnOn: boolean } | null> {
  try {
    const doc = await PDFDocument.load(b, { updateMetadata: false });
    let drawnOn = false;
    for (const page of doc.getPages()) {
      const annots = page.node.Annots();
      for (let i = 0; annots && i < annots.size() && !drawnOn; i++) {
        const a = annots.lookup(i);
        const kind = a instanceof PDFDict ? a.lookup(PDFName.of("Subtype")) : null;
        drawnOn = kind instanceof PDFName && COVERS.includes(kind.decodeText());
      }
    }
    return { pages: doc.getPageCount(), drawnOn };
  } catch {
    return null; // password-protected or damaged
  }
}

export type StoreResult = { ok: true; count: number; warning: string | null } | { ok: false; error: string };

/** Checks, encrypts and stores uploads. `packetOnly` files have to be ones a packet can hold. */
export async function storeFiles(me: Actor, files: File[], o: { docType: string; title?: string; packetOnly: boolean; numbersCovered?: boolean; sharedWithStudent?: boolean }): Promise<StoreResult> {
  if (!files.length) return { ok: false, error: "Pick at least one file." };
  if (!vaultReady()) return { ok: false, error: "Document storage isn't switched on yet, so nothing was saved." };
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.appealFiles).where(eq(schema.appealFiles.householdId, me.householdId));
  if (n + files.length > MAX_FILES) return { ok: false, error: `Up to ${MAX_FILES} documents. Remove one first, or combine pages into one PDF.` };
  const allowed: readonly string[] = o.packetOnly ? PACKET_TYPES : ANY_TYPES;
  const rows: (typeof schema.appealFiles.$inferInsert)[] = [];
  const drawn: string[] = [];
  for (const f of files) {
    const type = f.type === "image/jpg" ? "image/jpeg" : f.type;
    if (!allowed.includes(type)) return { ok: false, error: `${f.name}: use a PDF or a PNG/JPG image${o.packetOnly ? "" : ", or a .txt file"}. Save Word documents as PDF.` };
    if (f.size > MAX_FILE_BYTES) return { ok: false, error: `${f.name} is over 15 MB.` };
    const plain = Buffer.from(await f.arrayBuffer());
    if (!looksLike(type, plain)) return { ok: false, error: `${f.name} isn't really the kind of file its name says. Save it again as a PDF.` };
    let pages: number | null = type.startsWith("image/") ? 1 : null;
    if (type === "application/pdf") {
      const info = await inspectPdf(plain);
      if (!info && o.packetOnly) return { ok: false, error: `${f.name} is password-protected or damaged, so it can't go in a packet. Open it, print it to a new PDF, and upload that one.` };
      pages = info?.pages ?? null;
      if (info?.drawnOn) drawn.push(f.name);
    }
    const id = crypto.randomUUID();
    rows.push({
      id,
      householdId: me.householdId,
      filename: f.name.slice(0, 200) || "file",
      contentType: type,
      docType: o.docType,
      size: f.size,
      data: seal({ id, householdId: me.householdId }, plain),
      sealed: true,
      title: files.length === 1 ? (o.title ?? "").trim().slice(0, 120) : "",
      pages,
      packetOnly: o.packetOnly,
      numbersCovered: Boolean(o.numbersCovered) && !drawn.includes(f.name),
      sharedWithStudent: Boolean(o.sharedWithStudent),
      expiresOn: addDays(todayIso(), KEEP_DAYS),
      uploadedById: me.id,
    });
  }
  await db.insert(schema.appealFiles).values(rows);
  await logFiles(me.householdId, "added", rows.map((r) => docTitle({ title: r.title ?? "", docType: o.docType, filename: r.filename })), { userId: me.id });
  const warning = drawn.length
    ? `${drawn.join(", ")} has shapes drawn on top of the page. If one covers a number, the number is still in the file. Use a real redaction tool (in Preview: Tools > Redact), or print it, mark it and scan it, then upload that copy.`
    : null;
  return { ok: true, count: rows.length, warning };
}

// ---- reading ----

const meta = {
  id: schema.appealFiles.id,
  filename: schema.appealFiles.filename,
  contentType: schema.appealFiles.contentType,
  docType: schema.appealFiles.docType,
  title: schema.appealFiles.title,
  size: schema.appealFiles.size,
  pages: schema.appealFiles.pages,
  packetOnly: schema.appealFiles.packetOnly,
  numbersCovered: schema.appealFiles.numbersCovered,
  sharedWithStudent: schema.appealFiles.sharedWithStudent,
  expiresOn: schema.appealFiles.expiresOn,
  createdAt: schema.appealFiles.createdAt,
};

/** Every document's details, never its bytes. Parents only (the caller checks). */
export async function listFiles(householdId: string) {
  const db = await getDb();
  return db.select(meta).from(schema.appealFiles).where(eq(schema.appealFiles.householdId, householdId)).orderBy(asc(schema.appealFiles.createdAt));
}
export type FileMeta = Awaited<ReturnType<typeof listFiles>>[number];

/**
 * The documents a parent has shared for scholarship applications: details only. The one list of
 * family documents a student may see.
 */
export async function sharedFiles(householdId: string) {
  const db = await getDb();
  return db
    .select({ id: meta.id, filename: meta.filename, docType: meta.docType, title: meta.title, numbersCovered: meta.numbersCovered, createdAt: meta.createdAt })
    .from(schema.appealFiles)
    .where(and(eq(schema.appealFiles.householdId, householdId), eq(schema.appealFiles.sharedWithStudent, true)))
    .orderBy(asc(schema.appealFiles.createdAt));
}
export type SharedFile = Awaited<ReturnType<typeof sharedFiles>>[number];

/** A shared document's bytes, for anyone in its family. Null when it isn't shared. */
export async function openSharedFile(householdId: string, id: string): Promise<OpenFile | null> {
  const db = await getDb();
  const row = await db.query.appealFiles.findFirst({
    where: and(eq(schema.appealFiles.id, id), eq(schema.appealFiles.householdId, householdId), eq(schema.appealFiles.sharedWithStudent, true)),
  });
  return row ? open(row) : null;
}

/** One document's bytes for a parent of its family. The caller logs what it was opened for. */
export async function openFile(householdId: string, id: string): Promise<OpenFile | null> {
  const db = await getDb();
  const row = await db.query.appealFiles.findFirst({ where: and(eq(schema.appealFiles.id, id), eq(schema.appealFiles.householdId, householdId)) });
  return row ? open(row) : null;
}

/** What the AI may read to build a case: never a packet-only file. */
export async function filesForReading(householdId: string): Promise<OpenFile[]> {
  const db = await getDb();
  const rows = await db.query.appealFiles.findMany({ where: and(eq(schema.appealFiles.householdId, householdId), eq(schema.appealFiles.packetOnly, false)) });
  await logFiles(householdId, "read", rows.map(docTitle), { detail: "Claude, to build your case" });
  return rows.map(open);
}

/** One file for a review session (deploy/appeal.sh file): never a packet-only one, and the parents can see it was read. */
export async function fileForReview(id: string): Promise<OpenFile | null> {
  const db = await getDb();
  const row = await db.query.appealFiles.findFirst({ where: and(eq(schema.appealFiles.id, id), eq(schema.appealFiles.packetOnly, false)) });
  if (!row) return null;
  await logFiles(row.householdId, "read", [docTitle(row)], { detail: "a review session" });
  return open(row);
}

// ---- deleting ----

export async function deleteFile(me: Actor, id: string): Promise<void> {
  const db = await getDb();
  const [row] = await db
    .delete(schema.appealFiles)
    .where(and(eq(schema.appealFiles.id, id), eq(schema.appealFiles.householdId, me.householdId)))
    .returning({ title: schema.appealFiles.title, docType: schema.appealFiles.docType, filename: schema.appealFiles.filename });
  if (row) await logFiles(me.householdId, "removed", [docTitle(row)], { userId: me.id });
}

export async function deleteAllFiles(me: Actor): Promise<number> {
  const db = await getDb();
  const rows = await db
    .delete(schema.appealFiles)
    .where(eq(schema.appealFiles.householdId, me.householdId))
    .returning({ title: schema.appealFiles.title, docType: schema.appealFiles.docType, filename: schema.appealFiles.filename });
  await logFiles(me.householdId, "removed", rows.map(docTitle), { userId: me.id });
  return rows.length;
}

/**
 * Two weeks before a document's date, emails the parents; on the date, deletes it. Nothing is
 * deleted until an email about it has gone out at least a week earlier, so a mail outage or a
 * date set close by delays the deletion rather than skipping the warning.
 */
export async function expireFiles(today = todayIso(), now = new Date()): Promise<{ noticed: number; deleted: number }> {
  const db = await getDb();
  const due = await db
    .select({ ...meta, householdId: schema.appealFiles.householdId, expiryNoticeAt: schema.appealFiles.expiryNoticeAt })
    .from(schema.appealFiles)
    .where(and(isNotNull(schema.appealFiles.expiresOn), lte(schema.appealFiles.expiresOn, addDays(today, NOTICE_DAYS))));
  let noticed = 0;
  let deleted = 0;
  for (const householdId of new Set(due.map((f) => f.householdId))) {
    const mine = due.filter((f) => f.householdId === householdId);
    const fresh = mine.filter((f) => !f.expiryNoticeAt);
    if (fresh.length) {
      const parents = await db.query.users.findMany({ where: and(eq(schema.users.householdId, householdId), eq(schema.users.role, "parent"), isNotNull(schema.users.lastLoginAt)) });
      const link = `${appUrl()}/aid/special-circumstances/packets#documents`;
      let sent = 0;
      for (const p of parents) {
        try {
          await sendMail(documentsExpiringEmail(p.email, fresh.length, link), link);
          sent++;
        } catch (err) {
          console.error("[file-vault] expiry notice not sent:", err instanceof Error ? err.message : err);
        }
      }
      if (sent) {
        for (const f of fresh) await db.update(schema.appealFiles).set({ expiryNoticeAt: now }).where(eq(schema.appealFiles.id, f.id));
        noticed += fresh.length;
      }
    }
    for (const f of mine) {
      if (!f.expiryNoticeAt || f.expiresOn! > today || now.getTime() - f.expiryNoticeAt.getTime() < 7 * 86_400_000) continue;
      // the date again in the delete itself: a parent may have pushed it back since the read above
      const gone = await db.delete(schema.appealFiles).where(and(eq(schema.appealFiles.id, f.id), lte(schema.appealFiles.expiresOn, today))).returning({ id: schema.appealFiles.id });
      if (!gone.length) continue;
      await logFiles(householdId, "expired", [docTitle(f)]);
      deleted++;
    }
  }
  return { noticed, deleted };
}

/** Encrypts files uploaded before encryption existed. Safe to run again. */
export async function sealOldFiles(): Promise<number> {
  if (!vaultReady()) return 0;
  const db = await getDb();
  const ids = await db.select({ id: schema.appealFiles.id }).from(schema.appealFiles).where(eq(schema.appealFiles.sealed, false));
  let done = 0;
  for (const { id } of ids) {
    const row = await db.query.appealFiles.findFirst({ where: and(eq(schema.appealFiles.id, id), eq(schema.appealFiles.sealed, false)) });
    if (!row) continue;
    const plain = Buffer.from(row.data);
    const pages = row.contentType === "application/pdf" ? ((await inspectPdf(plain))?.pages ?? null) : row.contentType.startsWith("image/") ? 1 : null;
    await db
      .update(schema.appealFiles)
      .set({ data: seal(row, plain), sealed: true, pages })
      .where(and(eq(schema.appealFiles.id, id), eq(schema.appealFiles.sealed, false)));
    done++;
  }
  // the old rows' plain bytes stay in the table's free space until it's rewritten
  if (done) await db.execute(sql`vacuum full appeal_files`).catch((err) => console.error("[file-vault] vacuum failed:", err instanceof Error ? err.message : err));
  return done;
}

/** Called once at server start (src/instrumentation.ts). */
export function startVaultTimer(): void {
  const g = globalThis as unknown as { __vaultTimer?: NodeJS.Timeout };
  if (g.__vaultTimer) return;
  const tick = async () => {
    try {
      const { noticed, deleted } = await expireFiles();
      if (noticed || deleted) console.log(`documents: ${noticed} about to expire, ${deleted} deleted on their date`);
    } catch (err) {
      console.error("documents: expiry run failed", err);
    }
  };
  g.__vaultTimer = setInterval(tick, 6 * 60 * 60_000);
  g.__vaultTimer.unref?.();
  if (!vaultReady()) console.warn("documents: FILES_KEY isn't set (or isn't 64 hex characters), so uploads are refused");
  void sealOldFiles()
    .then((n) => n && console.log(`documents: encrypted ${n} older file(s)`))
    .catch((err) => console.error("documents: couldn't encrypt older files", err))
    .then(tick);
}
