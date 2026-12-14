"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { asColorMode, asTheme } from "@/lib/appearance";

/** Saves this person's theme and light/dark choice. Everyone picks their own; it doesn't touch the family. */
export async function saveAppearance(formData: FormData): Promise<void> {
  const me = await requireUser();
  const db = await getDb();
  await db
    .update(schema.users)
    .set({ theme: asTheme(formData.get("theme")), colorMode: asColorMode(formData.get("colorMode")) })
    .where(eq(schema.users.id, me.id));
  revalidatePath("/", "layout");
}
