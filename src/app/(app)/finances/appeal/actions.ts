"use server";

import crypto from "node:crypto";
import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requireParent } from "@/lib/auth";
import { APPEAL_TYPES, MAX_APPEAL_FILES, MAX_APPEAL_FILE_BYTES, decideProposal, isDocType } from "@/lib/appeal";
import { analyzeAppeal, appealAutoEnabled } from "@/lib/appeal-ai";

// Parents only, every action. Nothing here is written to the change log (the timeline is shared).

export type AppealState = { status: "idle" | "saved" | "error"; message?: string };

const PATH = "/finances/appeal";
// the parent walkthrough shows the same packet
const refresh = () => {
  revalidatePath(PATH);
  revalidatePath("/onboarding");
};

async function touch(householdId: string, userId: string, set: { notes?: string; requestedAt?: Date | null } = {}) {
  const db = await getDb();
  await db
    .insert(schema.appealPackets)
    .values({ householdId, updatedById: userId, ...set })
    .onConflictDoUpdate({ target: schema.appealPackets.householdId, set: { ...set, updatedById: userId, updatedAt: new Date() } });
}

export async function uploadAppealFiles(_prev: AppealState, formData: FormData): Promise<AppealState> {
  const me = await requireParent();
  const files = formData.getAll("files").filter((f): f is File => typeof f === "object" && "arrayBuffer" in f && f.size > 0);
  const docTypeRaw = String(formData.get("docType") ?? "other");
  const docType = isDocType(docTypeRaw) ? docTypeRaw : "other";
  if (!files.length) return { status: "error", message: "Pick at least one file." };
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.appealFiles).where(eq(schema.appealFiles.householdId, me.householdId));
  if (n + files.length > MAX_APPEAL_FILES) return { status: "error", message: `Up to ${MAX_APPEAL_FILES} files in the packet. Remove one first, or combine pages into one PDF.` };
  for (const f of files) {
    const type = f.type === "image/jpg" ? "image/jpeg" : f.type;
    if (!(APPEAL_TYPES as readonly string[]).includes(type)) {
      return { status: "error", message: `${f.name}: use a PDF, an image (PNG/JPG) or a .txt file. Save Word documents as PDF.` };
    }
    if (f.size > MAX_APPEAL_FILE_BYTES) return { status: "error", message: `${f.name} is over 15 MB.` };
  }
  for (const f of files) {
    await db.insert(schema.appealFiles).values({
      id: crypto.randomUUID(),
      householdId: me.householdId,
      filename: f.name.slice(0, 200) || "file",
      contentType: f.type === "image/jpg" ? "image/jpeg" : f.type,
      docType,
      size: f.size,
      data: Buffer.from(await f.arrayBuffer()),
      uploadedById: me.id,
    });
  }
  await touch(me.householdId, me.id);
  refresh();
  return { status: "saved", message: `Added ${files.length} file${files.length === 1 ? "" : "s"}.` };
}

export async function removeAppealFile(formData: FormData): Promise<void> {
  const me = await requireParent();
  const id = String(formData.get("id") ?? "");
  const db = await getDb();
  await db.delete(schema.appealFiles).where(and(eq(schema.appealFiles.id, id), eq(schema.appealFiles.householdId, me.householdId)));
  refresh();
}

/** Accept or dismiss a fact found in the documents (form: id, decision = accept | dismiss). */
export async function decideFact(formData: FormData): Promise<void> {
  const me = await requireParent();
  await decideProposal(me.householdId, me.id, String(formData.get("id") ?? ""), formData.get("decision") === "accept");
  refresh();
}

export async function saveAppealNotes(_prev: AppealState, formData: FormData): Promise<AppealState> {
  const me = await requireParent();
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 8000);
  await touch(me.householdId, me.id, { notes });
  revalidatePath(PATH);
  return { status: "saved", message: "Saved." };
}

/** Asks for a (new) read of the packet: right away through the API when it's switched on, else in the next review. */
export async function requestAppealAnalysis(): Promise<AppealState> {
  const me = await requireParent();
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.appealFiles).where(eq(schema.appealFiles.householdId, me.householdId));
  const packet = await db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, me.householdId) });
  if (!n && !packet?.notes.trim() && !Object.keys(packet?.answers ?? {}).length) {
    return { status: "error", message: "Add the packet first: a file, your answers or a few notes." };
  }
  await touch(me.householdId, me.id, { requestedAt: new Date() });
  if (appealAutoEnabled()) {
    try {
      await analyzeAppeal(me.householdId);
    } catch (err) {
      revalidatePath(PATH);
      return { status: "error", message: err instanceof Error ? err.message : "Couldn't read it right now; it's queued for a review." };
    }
    revalidatePath(PATH);
    return { status: "saved", message: "Done. The plan is below." };
  }
  revalidatePath(PATH);
  return { status: "saved", message: "Requested. The packet is read in a review, and the plan shows up here." };
}
