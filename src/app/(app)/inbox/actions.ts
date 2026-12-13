"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { addLesson, ignoreIntake, receivePaste, type InboundFile } from "@/lib/intake";
import { readIntakeWithAI } from "@/lib/intake-ai";

export type PasteState = { status: "idle" | "saved" | "error"; message?: string };

export async function pasteIntake(_prev: PasteState, formData: FormData): Promise<PasteState> {
  const me = await requireUser();
  const body = String(formData.get("body") ?? "");
  const note = String(formData.get("note") ?? "");
  const files: InboundFile[] = [];
  for (const v of formData.getAll("files")) {
    if (typeof v === "object" && "arrayBuffer" in v && v.size > 0) {
      files.push({ filename: v.name, contentType: v.type || "application/octet-stream", data: Buffer.from(await v.arrayBuffer()) });
    }
  }
  const res = await receivePaste(me, body, note, files);
  if (!res.ok) return { status: "error", message: res.error };
  revalidatePath("/inbox");
  if (res.duplicate) return { status: "error", message: res.duplicate };
  after(() => readIntakeWithAI(res.itemId));
  return {
    status: res.skipped.length ? "error" : "saved",
    message: res.skipped.length ? `Saved, but: ${res.skipped.join(" ")}` : "Got it. It's in the inbox below.",
  };
}

export async function dismissIntake(formData: FormData): Promise<void> {
  const me = await requireUser();
  await ignoreIntake(String(formData.get("itemId") ?? ""), `Dismissed by ${me.name.split(" ")[0] || "a family member"}.`, me.householdId);
  revalidatePath("/inbox");
}

export type TeachState = { status: "idle" | "saved" | "error"; message?: string };

/** A family member's correction on an item becomes a lesson for future reads. */
export async function teachIntake(itemId: string, _prev: TeachState, formData: FormData): Promise<TeachState> {
  const me = await requireUser();
  const text = String(formData.get("lesson") ?? "").trim();
  if (!text) return { status: "error", message: "What should it do differently?" };
  const db = await getDb();
  const item = await db.query.intakeItems.findFirst({
    where: and(eq(schema.intakeItems.id, itemId), eq(schema.intakeItems.householdId, me.householdId)),
  });
  if (!item) return { status: "error", message: "That item is gone." };
  await addLesson({ householdId: me.householdId, itemId, text: `${text} (about "${item.subject || "an email"}")`, createdById: me.id, source: "family" });
  revalidatePath("/inbox");
  return { status: "saved", message: "Thanks. It'll use this from the next email on. Fix this one's details on the school page." };
}

export async function removeLesson(formData: FormData): Promise<void> {
  const me = await requireUser();
  const db = await getDb();
  await db
    .delete(schema.intakeLessons)
    .where(and(eq(schema.intakeLessons.id, String(formData.get("lessonId") ?? "")), eq(schema.intakeLessons.householdId, me.householdId)));
  revalidatePath("/inbox");
}
