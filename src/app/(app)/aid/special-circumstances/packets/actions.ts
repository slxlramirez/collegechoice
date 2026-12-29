"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb, schema } from "@/db";
import { requireParent } from "@/lib/auth";
import { isDocType } from "@/lib/appeal";
import { saveSender } from "@/lib/appeal-letter";
import { deleteAllFiles, deleteFile, storeFiles } from "@/lib/file-vault";
import { todayIso } from "@/lib/format";
import type { PacketKind } from "@/lib/packet-schema";
import { createPacket, deletePacket, markPacketSent, savePacket, saveSharedLetter } from "@/lib/packets";

// Parents only, every action. Nothing here is written to the change log (the timeline is shared).

export type PacketState = { status: "idle" | "saved" | "warning" | "error"; message?: string };

const refresh = () => {
  revalidatePath("/aid", "layout");
  revalidatePath("/scholarships"); // shared documents tick steps there
};
const text = (fd: FormData, k: string) => String(fd.get(k) ?? "");

export async function startPacket(fd: FormData): Promise<void> {
  const me = await requireParent();
  const kind = text(fd, "kind");
  if (!["school", "scholarship", "other"].includes(kind)) return;
  const id = await createPacket(me, kind as PacketKind, text(fd, "target"));
  refresh();
  redirect(id ? `/aid/special-circumstances/packets/${id}` : "/aid/special-circumstances/packets");
}

export async function savePacketForm(_prev: PacketState, fd: FormData): Promise<PacketState> {
  const me = await requireParent();
  let documents: unknown = [];
  try {
    documents = JSON.parse(text(fd, "documents") || "[]");
  } catch {
    return { status: "error", message: "Couldn't read which documents were picked. Reload the page and try again." };
  }
  const res = await savePacket(me, text(fd, "id"), {
    subject: text(fd, "subject"),
    greeting: text(fd, "greeting"),
    body: text(fd, "body"),
    voice: text(fd, "voice"),
    withLetter: fd.get("withLetter") === "1",
    documents,
    charLimit: text(fd, "charLimit"),
    pageLimit: text(fd, "pageLimit"),
    notes: text(fd, "notes"),
  });
  if (!res.ok) return { status: "error", message: res.error };
  refresh();
  return { status: "saved", message: "Saved." };
}

export async function removePacket(fd: FormData): Promise<void> {
  const me = await requireParent();
  await deletePacket(me.householdId, text(fd, "id"));
  refresh();
  redirect("/aid/special-circumstances/packets");
}

/** form: id, sent = 1 (today) | 0 */
export async function setPacketSent(fd: FormData): Promise<void> {
  const me = await requireParent();
  await markPacketSent(me, text(fd, "id"), text(fd, "sent") === "1" ? todayIso() : null);
  refresh();
}

export async function saveLetterForm(_prev: PacketState, fd: FormData): Promise<PacketState> {
  const me = await requireParent();
  const kind = text(fd, "kind") === "scholarship" ? "scholarship" : "school";
  await saveSharedLetter(me.householdId, kind, { subject: text(fd, "subject"), body: text(fd, "body") });
  refresh();
  return { status: "saved", message: "Saved. Packets you haven't tailored use it now." };
}

export async function saveSignerForm(_prev: PacketState, fd: FormData): Promise<PacketState> {
  const me = await requireParent();
  const res = await saveSender(me.householdId, me.id, Object.fromEntries(["signers", "student", "address", "phone", "email"].map((k) => [k, text(fd, k)])));
  if (!res.ok) return { status: "error", message: res.error };
  refresh();
  return { status: "saved", message: "Saved." };
}

// ---- documents ----

export async function uploadDocuments(_prev: PacketState, fd: FormData): Promise<PacketState> {
  const me = await requireParent();
  const files = fd.getAll("files").filter((f): f is File => typeof f === "object" && "arrayBuffer" in f && f.size > 0);
  const docType = text(fd, "docType");
  const res = await storeFiles(me, files, { docType: isDocType(docType) ? docType : "other", title: text(fd, "title"), packetOnly: true, numbersCovered: fd.get("numbersCovered") === "1", sharedWithStudent: fd.get("sharedWithStudent") === "1" });
  if (!res.ok) return { status: "error", message: res.error };
  refresh();
  if (res.warning) return { status: "warning", message: `Added, but check it. ${res.warning}` };
  return { status: "saved", message: res.count === 1 ? "Added and encrypted." : `Added and encrypted ${res.count} documents.` };
}

/** form: id, title, docType, numbersCovered, packetOnly, expiresOn (blank keeps it until you delete it) */
export async function saveDocument(_prev: PacketState, fd: FormData): Promise<PacketState> {
  const me = await requireParent();
  const expires = text(fd, "expiresOn").trim();
  if (expires && (!/^\d{4}-\d{2}-\d{2}$/.test(expires) || Number.isNaN(Date.parse(expires)) || expires <= todayIso())) return { status: "error", message: "Pick a delete date after today, or leave it blank to keep the document." };
  const docType = text(fd, "docType");
  const db = await getDb();
  const mine = and(eq(schema.appealFiles.id, text(fd, "id")), eq(schema.appealFiles.householdId, me.householdId));
  const [was] = await db.select({ expiresOn: schema.appealFiles.expiresOn }).from(schema.appealFiles).where(mine);
  if (!was) return { status: "error", message: "That document is gone." };
  await db
    .update(schema.appealFiles)
    .set({
      title: text(fd, "title").trim().slice(0, 120),
      ...(isDocType(docType) ? { docType } : {}),
      numbersCovered: fd.get("numbersCovered") === "1",
      packetOnly: fd.get("packetOnly") === "1",
      sharedWithStudent: fd.get("sharedWithStudent") === "1",
      expiresOn: expires || null,
      // a new date gets its own warning email
      ...(was.expiresOn !== (expires || null) ? { expiryNoticeAt: null } : {}),
    })
    .where(mine);
  refresh();
  return { status: "saved", message: "Saved." };
}

export async function removeDocument(fd: FormData): Promise<void> {
  const me = await requireParent();
  await deleteFile(me, text(fd, "id"));
  refresh();
}

export async function removeAllDocuments(fd: FormData): Promise<void> {
  const me = await requireParent();
  if (fd.get("sure") !== "1") return;
  await deleteAllFiles(me);
  refresh();
}
