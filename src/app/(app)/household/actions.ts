"use server";

import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/db";
import type { User } from "@/db/schema";
import { INVITE_LINK_DAYS, createSignInLink, normalizeEmail, requireUser } from "@/lib/auth";
import { inviteEmail, sendMail } from "@/lib/email";
import { canInvite } from "@/lib/invites";

export type InviteState = { status: "idle" | "sent" | "error"; message?: string; devLink?: string; userId?: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function sendInvite(inviter: User, invitee: User) {
  const db = await getDb();
  const household = await db.query.households.findFirst({ where: eq(schema.households.id, inviter.householdId) });
  const link = await createSignInLink(invitee.email, INVITE_LINK_DAYS * 24 * 60 * 60 * 1000);
  return sendMail(inviteEmail(invitee.email, inviter.name, household?.name ?? "your family", link, INVITE_LINK_DAYS), link);
}

export async function inviteMember(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const me = await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const role = String(formData.get("role") ?? "");

  if (!name) return { status: "error", message: "Add their name." };
  if (name.length > 80) return { status: "error", message: "Keep the name under 80 characters." };
  if (!EMAIL_RE.test(email)) return { status: "error", message: "Enter a valid email address." };
  if (role !== "parent" && role !== "student") return { status: "error", message: "Choose a role." };
  if (!(await canInvite(me, role))) return { status: "error", message: "Only a parent can invite people to this family." };

  const db = await getDb();
  if (await db.query.users.findFirst({ where: eq(schema.users.email, email) })) {
    return { status: "error", message: "That email already has an account." };
  }

  const [invitee] = await db
    .insert(schema.users)
    .values({ id: crypto.randomUUID(), householdId: me.householdId, email, name, role, invitedById: me.id })
    .returning();

  const { devLink } = await sendInvite(me, invitee);
  revalidatePath("/household");
  revalidatePath("/");
  return { status: "sent", message: `Invite sent to ${email}.`, devLink, userId: invitee.id };
}

export async function resendInvite(userId: string, _prev: InviteState): Promise<InviteState> {
  const me = await requireUser();
  const db = await getDb();
  const invitee = await db.query.users.findFirst({
    where: and(eq(schema.users.id, userId), eq(schema.users.householdId, me.householdId), isNull(schema.users.lastLoginAt)),
  });
  // parents manage every invite; a student only the one they sent
  if (!invitee || (me.role !== "parent" && invitee.invitedById !== me.id)) return { status: "error", message: "Invite not found." };
  const { devLink } = await sendInvite(me, invitee);
  return { status: "sent", message: "Invite re-sent.", devLink };
}

export async function cancelInvite(formData: FormData): Promise<void> {
  const me = await requireUser();
  const userId = String(formData.get("userId") ?? "");
  const db = await getDb();
  await db
    .delete(schema.users)
    .where(
      and(
        eq(schema.users.id, userId),
        eq(schema.users.householdId, me.householdId),
        isNull(schema.users.lastLoginAt),
        ...(me.role === "parent" ? [] : [eq(schema.users.invitedById, me.id)]),
      ),
    );
  revalidatePath("/household");
  revalidatePath("/");
}
