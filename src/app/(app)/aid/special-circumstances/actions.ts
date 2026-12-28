"use server";

import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import { requireParent } from "@/lib/auth";
import { decideProposal, isDocType } from "@/lib/appeal";
import { analyzeAppeal, appealAutoEnabled } from "@/lib/appeal-ai";
import { getCase, saveInterviewAnswer, setProofMark } from "@/lib/appeal-case";
import { deleteFile, storeFiles } from "@/lib/file-vault";
import { settledAnswer, sortItems, sortProgress } from "@/lib/appeal-sort";
import { analyzeCase, caseAutoEnabled } from "@/lib/appeal-case-ai";
import { editLetter, saveSender } from "@/lib/appeal-letter";
import { draftLetter } from "@/lib/appeal-letter-ai";
import { notifyAppealQueued } from "@/lib/appeal-notices";
import { REQUEST_KEYS } from "@/lib/aid-catalog";
import { saveAidStatus } from "@/lib/aid-status";

// Parents only, every action. Nothing here is written to the change log (the timeline is shared).

export type AppealState = { status: "idle" | "saved" | "error"; message?: string };

const PATH = "/aid/special-circumstances";
// every step reads the same packet, and so do the parent walkthrough and the Financial aid page
const refresh = () => {
  revalidatePath(PATH, "layout");
  revalidatePath("/aid", "layout"); // and the packets under it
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
  const docType = String(formData.get("docType") ?? "other");
  const readable = formData.get("readable") === "1";
  const res = await storeFiles(me, files, { docType: isDocType(docType) ? docType : "other", packetOnly: !readable });
  if (!res.ok) return { status: "error", message: res.error };
  if (readable) await touch(me.householdId, me.id); // a packet-only file changes nothing the case was built from
  refresh();
  if (res.warning) return { status: "error", message: `Added, but check it: ${res.warning}` };
  return { status: "saved", message: `Added ${res.count} file${res.count === 1 ? "" : "s"}.` };
}

export async function removeAppealFile(formData: FormData): Promise<void> {
  const me = await requireParent();
  await deleteFile(me, String(formData.get("id") ?? ""));
  refresh();
}

/** Accept or dismiss a fact found in the documents (form: id, decision = accept | dismiss). */
export async function decideFact(formData: FormData): Promise<void> {
  const me = await requireParent();
  await decideProposal(me.householdId, me.id, String(formData.get("id") ?? ""), formData.get("decision") === "accept");
  refresh();
}

/**
 * Saves the story. "Save and continue" (intent = continue) then goes on to Sort it out, building
 * the case on the way when there isn't one yet: right away through the API, else queued for a review.
 */
export async function saveAppealNotes(_prev: AppealState, formData: FormData): Promise<AppealState> {
  const me = await requireParent();
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 20000);
  const db = await getDb();
  const packet = await db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, me.householdId) });
  // saving the same words again isn't a change, so it mustn't make the case look out of date
  if (notes !== (packet?.notes ?? "")) await touch(me.householdId, me.id, { notes });
  refresh();
  const hasCase = Boolean(await getCase(me.householdId)) || Boolean(packet?.caseRequestedAt);
  if (formData.get("intent") !== "continue") {
    return { status: "saved", message: hasCase ? "Saved." : "Saved. Build your case to go on to Sort it out." };
  }
  if (!hasCase) {
    const built = await buildCase(me);
    if (built.status === "error") return built;
  }
  redirect(`${PATH}/interview`);
}

/** Asks for a (new) read of the packet: right away through the API when it's switched on, else in the next review. */
export async function requestAppealAnalysis(): Promise<AppealState> {
  const me = await requireParent();
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.appealFiles).where(and(eq(schema.appealFiles.householdId, me.householdId), eq(schema.appealFiles.packetOnly, false)));
  const packet = await db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, me.householdId) });
  if (!n && !packet?.notes.trim() && !Object.keys(packet?.answers ?? {}).length) {
    return { status: "error", message: "Add the packet first: a file, your answers or a few notes." };
  }
  const already = Boolean(packet?.requestedAt); // asked before and still waiting: they've had the email
  // not through touch(): asking for a read isn't a change to the packet
  await db
    .insert(schema.appealPackets)
    .values({ householdId: me.householdId, requestedAt: new Date() })
    .onConflictDoUpdate({ target: schema.appealPackets.householdId, set: { requestedAt: new Date() } });
  if (appealAutoEnabled()) {
    try {
      await analyzeAppeal(me.householdId);
    } catch (err) {
      if (!already) await notifyAppealQueued(me.householdId, me.id, "plan");
      refresh();
      return { status: "error", message: err instanceof Error ? err.message : "Couldn't read it right now; it's queued for a review." };
    }
    refresh();
    return { status: "saved", message: "Done. The plan is below." };
  }
  if (!already) await notifyAppealQueued(me.householdId, me.id, "plan");
  refresh();
  return { status: "saved", message: "Requested. The packet is read in a review. We'll email you when the plan is here." };
}

/** Builds (or rebuilds) the case: right away through the API when it's switched on, else in the next review. */
export async function requestCase(): Promise<AppealState> {
  return buildCase(await requireParent());
}

async function buildCase(me: { id: string; householdId: string }): Promise<AppealState> {
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.appealFiles).where(and(eq(schema.appealFiles.householdId, me.householdId), eq(schema.appealFiles.packetOnly, false)));
  const packet = await db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, me.householdId) });
  if (!n && !packet?.notes.trim() && !Object.keys(packet?.answers ?? {}).length) {
    return { status: "error", message: "Tell your story first: a few sentences, your answers or a file." };
  }
  const already = Boolean(packet?.caseRequestedAt); // asked before and still waiting: they've had the email
  if (caseAutoEnabled()) {
    try {
      await analyzeCase(me.householdId, me.id);
    } catch (err) {
      // queue it for a review so the request isn't lost
      await db.update(schema.appealPackets).set({ caseRequestedAt: new Date() }).where(eq(schema.appealPackets.householdId, me.householdId));
      if (!already) await notifyAppealQueued(me.householdId, me.id, "case");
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
  if (!already) await notifyAppealQueued(me.householdId, me.id, "case");
  refresh();
  return { status: "saved", message: "Requested. Your case is built in a review. We'll email you when it's ready." };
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

/**
 * Settles one item on Sort it out (form: id, mode, text; see settledAnswer) and goes on to the next
 * open one. The wording and options come from the case, never from the form. An empty box settles
 * nothing and stays on the item.
 */
export async function settleItem(formData: FormData): Promise<void> {
  const me = await requireParent();
  const id = String(formData.get("id") ?? "");
  const row = await getCase(me.householdId);
  const item = row ? sortItems(row.data).find((i) => i.id === id) : undefined;
  if (!item) redirect(`${PATH}/interview`);
  const [mode, pick] = String(formData.get("mode") ?? "").split(":");
  const answer = settledAnswer(item, mode, mode === "pick" ? (pick ?? "") : String(formData.get(`text-${mode}`) ?? ""));
  if (!answer) redirect(`${PATH}/interview?at=${encodeURIComponent(id)}`);
  await saveInterviewAnswer(me.householdId, me.id, { id, question: item.title, why: item.fix || item.detail, answer });
  // That was the last one: what they settled changes the case, so ask for the rewrite now instead of
  // leaving a button to find. Through the API the rebuild takes a minute and counts against the
  // month's reads, so there it stays their click.
  if (!caseAutoEnabled()) {
    const db = await getDb();
    const packet = await db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, me.householdId) });
    if (packet && !packet.caseRequestedAt && sortProgress(row!.data, packet.interview).open.length === 0) await buildCase(me);
  }
  refresh();
  redirect(`${PATH}/interview`);
}

/** Puts a settled item back in the list to settle again, or drops an earlier answer (form: id). */
export async function reopenItem(formData: FormData): Promise<void> {
  const me = await requireParent();
  const id = String(formData.get("id") ?? "");
  await saveInterviewAnswer(me.householdId, me.id, { id, question: "", why: "", answer: "" });
  refresh();
  redirect(`${PATH}/interview?at=${encodeURIComponent(id)}`);
}

/** Marks a checklist item (form: key, mark = requested | not_needed | clear). */
export async function markProof(formData: FormData): Promise<void> {
  const me = await requireParent();
  await setProofMark(me.householdId, me.id, String(formData.get("key") ?? ""), String(formData.get("mark") ?? ""));
  refresh();
}

/**
 * Where one school's aid stands (form: schoolId plus any of fafsaFiledOn, cssFiledOn, needOfferOn,
 * appealStatus, appealSentOn, studentId, and office:<key> fields for what the aid office said). Only the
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
    studentId: field("studentId"),
    officeAnswers: Object.keys(office).length ? office : undefined,
  });
  refresh();
}

/** Drafts (or redrafts) the letter from the case: right away through the API when it's switched on, else in the next review. */
export async function requestLetter(): Promise<AppealState> {
  const me = await requireParent();
  if (!(await getCase(me.householdId))) return { status: "error", message: "Build your case first. The letter is written from it." };
  const db = await getDb();
  const packet = await db.query.appealPackets.findFirst({ where: eq(schema.appealPackets.householdId, me.householdId) });
  const queue = async () => {
    await db.update(schema.appealPackets).set({ letterRequestedAt: new Date() }).where(eq(schema.appealPackets.householdId, me.householdId));
    // asked before and still waiting: they've had the email
    if (!packet?.letterRequestedAt) await notifyAppealQueued(me.householdId, me.id, "letter");
  };
  if (caseAutoEnabled()) {
    try {
      await draftLetter(me.householdId, me.id);
    } catch (err) {
      await queue(); // so the request isn't lost
      refresh();
      return { status: "error", message: err instanceof Error ? err.message : "Couldn't draft it right now; it's queued for a review." };
    }
    refresh();
    return { status: "saved", message: "Done. Read it through below." };
  }
  await queue();
  refresh();
  return { status: "saved", message: "Requested. Your letter is drafted in a review. We'll email you when it's ready." };
}

/** Takes a waiting request back out of the queue (form: kind = case | letter). What's already built stays. */
export async function cancelRequest(formData: FormData): Promise<void> {
  const me = await requireParent();
  const set = formData.get("kind") === "letter" ? { letterRequestedAt: null } : { caseRequestedAt: null };
  const db = await getDb();
  await db.update(schema.appealPackets).set(set).where(eq(schema.appealPackets.householdId, me.householdId));
  refresh();
}

/** A parent's own wording (form: subject, opening, body, closing, request:<key>). */
export async function saveLetterText(_prev: AppealState, formData: FormData): Promise<AppealState> {
  const me = await requireParent();
  const text = (k: string) => String(formData.get(k) ?? "");
  const requests: Record<string, string> = {};
  for (const k of REQUEST_KEYS) if (formData.has(`request:${k}`)) requests[k] = text(`request:${k}`);
  const res = await editLetter(me.householdId, { subject: text("subject"), opening: text("opening"), body: text("body"), closing: text("closing"), requests });
  if (!res.ok) return { status: "error", message: res.error };
  refresh();
  return { status: "saved", message: "Saved. Every school's packet now uses this wording." };
}

/** Who signs the letter (form: signers, student, address, phone, email). */
export async function saveSenderDetails(_prev: AppealState, formData: FormData): Promise<AppealState> {
  const me = await requireParent();
  const res = await saveSender(me.householdId, me.id, Object.fromEntries(["signers", "student", "address", "phone", "email"].map((k) => [k, String(formData.get(k) ?? "")])));
  if (!res.ok) return { status: "error", message: res.error };
  refresh();
  return { status: "saved", message: "Saved." };
}
