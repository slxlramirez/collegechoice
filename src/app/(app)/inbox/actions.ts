"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { ignoreIntake, receivePaste, type InboundFile } from "@/lib/intake";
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
  after(() => readIntakeWithAI(res.itemId));
  revalidatePath("/inbox");
  return { status: "saved", message: "Got it. It's in the inbox below." };
}

export async function dismissIntake(formData: FormData): Promise<void> {
  const me = await requireUser();
  await ignoreIntake(String(formData.get("itemId") ?? ""), `Dismissed by ${me.name.split(" ")[0] || "a family member"}.`, me.householdId);
  revalidatePath("/inbox");
}
