"use server";

import crypto from "node:crypto";
import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requireParent } from "@/lib/auth";
import { APPEAL_TYPES, MAX_APPEAL_FILES, MAX_APPEAL_FILE_BYTES, decideProposal, isDocType } from "@/lib/appeal";
import { analyzeAppeal, appealAutoEnabled } from "@/lib/appeal-ai";
import { saveInterviewAnswer, setProofMark } from "@/lib/appeal-case";
import { analyzeCase, caseAutoEnabled } from "@/lib/appeal-case-ai";
import { saveAidStatus } from "@/lib/aid-status";

// Parents only, every action. Nothing here is written to the change log (the timeline is shared).

export type AppealState = { status: "idle" | "saved" | "error"; message?: string };

const PATH = "/aid/special-circumstances";
// every step reads the same packet, and so do the parent walkthrough and the Financial aid page
const refresh = () => {
  revalidatePath(PATH, "layout");
  revalidatePath("/aid");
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
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 20000);
  await touch(me.householdId, me.id, { notes });
  refresh();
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
  // not through touch(): asking for a read isn't a change to the packet
  await db
    .insert(schema.appealPackets)
    .values({ householdId: me.householdId, requestedAt: new Date() })
    .onConflictDoUpdate({ target: schema.appealPackets.householdId, set: { requestedAt: new Date() } });
  if (appealAutoEnabled()) {
    try {
      await analyzeAppeal(me.householdId);
    } catch (err) {
      refresh();
      return { status: "error", message: err instanceof Error ? err.message : "Couldn't read it right now; it's queued for a review." };
    }
    refresh();
    return { status: "saved", message: "Done. The plan is below." };
  }
  refresh();
  return { status: "saved", message: "Requested. The packet is read in a review, and the plan shows up here." };
}

/** Builds (or rebuilds) the case: right away through the API when it's switched on, else in the next review. */
export async function requestCase(): Promise<AppealState> {
  const me = await requireParent();
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.appealFiles).where(eq(schema.appealFiles.householdId, me.householdId));
  const packet = await db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, me.householdId) });
  if (!n && !packet?.notes.trim() && !Object.keys(packet?.answers ?? {}).length) {
    return { status: "error", message: "Tell your story first: a few sentences, your answers or a file." };
  }
  if (caseAutoEnabled()) {
    try {
      await analyzeCase(me.householdId, me.id);
    } catch (err) {
      // queue it for a review so the request isn't lost
      await db.update(schema.appealPackets).set({ caseRequestedAt: new Date() }).where(eq(schema.appealPackets.householdId, me.householdId));
      refresh();
      return { status: "error", message: err instanceof Error ? err.message : "Couldn't build it right now; it's queued for a review." };
    }
    refresh();
    return { status: "saved", message: "Done. Your case is ready." };
  }
  // not through touch(): asking for a read isn't a change to the packet, so it mustn't make the case look out of date
  await db
    .insert(schema.appealPackets)
    .values({ householdId: me.householdId, caseRequestedAt: new Date() })
    .onConflictDoUpdate({ target: schema.appealPackets.householdId, set: { caseRequestedAt: new Date() } });
  refresh();
  return { status: "saved", message: "Requested. Your case is built in a review and shows up here." };
}

/** One interview answer (form: id, question, why, answer). A blank answer clears it. */
export async function answerQuestion(_prev: AppealState, formData: FormData): Promise<AppealState> {
  const me = await requireParent();
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { status: "error", message: "That question is no longer open." };
  const answer = String(formData.get("answer") ?? "");
  await saveInterviewAnswer(me.householdId, me.id, { id, question: String(formData.get("question") ?? ""), why: String(formData.get("why") ?? ""), answer });
  refresh();
  return { status: "saved", message: answer.trim() ? "Saved." : "Cleared." };
}

/** Marks a checklist item (form: key, mark = requested | not_needed | clear). */
export async function markProof(formData: FormData): Promise<void> {
  const me = await requireParent();
  await setProofMark(me.householdId, me.id, String(formData.get("key") ?? ""), String(formData.get("mark") ?? ""));
  refresh();
}

/**
 * Where one school's aid stands (form: schoolId plus any of fafsaFiledOn, cssFiledOn, needOfferOn,
 * appealStatus, appealSentOn, and office:<key> fields for what the aid office said). Only the
 * fields in the form change.
 */
export async function saveSchoolAid(formData: FormData): Promise<void> {
  const me = await requireParent();
  const field = (k: string) => (formData.has(k) ? String(formData.get(k) ?? "").trim() : undefined);
  const office: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (k.startsWith("office:")) office[k.slice(7)] = String(v);
  await saveAidStatus(me.householdId, me.id, String(formData.get("schoolId") ?? ""), {
    fafsaFiledOn: field("fafsaFiledOn"),
    cssFiledOn: field("cssFiledOn"),
    needOfferOn: field("needOfferOn"),
    appealStatus: field("appealStatus"),
    appealSentOn: field("appealSentOn"),
    officeAnswers: Object.keys(office).length ? office : undefined,
  });
  refresh();
}
