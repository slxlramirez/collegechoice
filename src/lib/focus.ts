import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { User } from "@/db/schema";
import { daysFromToday, money, shortDate, todayIso } from "./format";
import { getFamilyProfile, getStudentProfile } from "./profile";

// "If you do nothing else today, do this." One pick per person per day, chosen by urgency x
// dollars at stake from that person's own to-dos, scholarship deadlines and setup steps. No AI:
// it's instant and free, and the reason is written from the facts.

export type FocusCandidate = { key: string; title: string; why: string; href: string; score: number };

function urgency(days: number | null): number {
  if (days == null) return 0.15; // undated: only wins when nothing is dated
  if (days < 0) return 3; // overdue
  return 2.5 / (days + 1); // today 2.5, tomorrow 1.25, a week out ~0.3
}

function dueWords(days: number | null, date: string | null): string {
  if (days == null || !date) return "";
  if (days < 0) return `It was due ${shortDate(date)}. Late is still better than never for most of these.`;
  if (days === 0) return "It's due today.";
  if (days === 1) return "It's due tomorrow.";
  return `It's due ${shortDate(date)}, ${days} days from now.`;
}

export async function focusCandidates(user: User): Promise<FocusCandidate[]> {
  const db = await getDb();
  const out: FocusCandidate[] = [];
  const isStudent = user.role === "student";

  // setup steps that make everything else smarter
  if (isStudent) {
    const p = await getStudentProfile(user.id);
    if (!p?.completedAt) {
      out.push({ key: "profile", title: "Finish your profile walkthrough", why: "About ten minutes. It's how the app finds scholarships that fit you specifically.", href: "/onboarding", score: 2 });
    }
  } else {
    const fam = await getFamilyProfile(user.householdId);
    if (!fam.annualBudget && !fam.incomeBand) {
      out.push({ key: "family", title: "Fill in the family profile", why: "Two minutes. Your budget and merit-first preference sharpen every scholarship match and the aid outlook.", href: "/onboarding", score: 1.2 });
    }
  }

  // my to-dos (mine or shared), weighted by kind
  const tasks = await db.query.tasks.findMany({ where: and(eq(schema.tasks.householdId, user.householdId), eq(schema.tasks.done, false)) });
  const schools = await db.query.schools.findMany({ where: eq(schema.schools.householdId, user.householdId) });
  const nameOf = new Map(schools.map((s) => [s.id, s.name]));
  const scholarshipByTask = new Map(
    (await db.query.scholarships.findMany({ where: eq(schema.scholarships.householdId, user.householdId) }))
      .filter((s) => s.taskId)
      .map((s) => [s.taskId!, s]),
  );
  const KIND_WEIGHT: Record<string, number> = { scholarship: 1.6, financial_aid: 1.5, application: 1.4, enrollment: 1.1, testing: 1, housing: 0.9, visit: 0.8, other: 0.7 };
  for (const t of tasks) {
    if (t.owner !== "both" && t.owner !== user.role) continue;
    const days = t.dueDate ? daysFromToday(t.dueDate) : null;
    if (days != null && days > 60) continue;
    const sch = scholarshipByTask.get(t.id);
    const dollars = sch?.amountMax ?? sch?.amountMin ?? 0;
    const school = t.schoolId ? nameOf.get(t.schoolId) : null;
    out.push({
      key: `task:${t.id}`,
      title: t.title,
      why: [school ? `For ${school}.` : "", dueWords(days, t.dueDate), dollars ? `Worth up to ${money(dollars)}.` : ""].filter(Boolean).join(" ") || "On the game plan.",
      href: t.schoolId ? `/schools/${t.schoolId}` : sch ? `/scholarships#s-${sch.id}` : "/plan",
      score: urgency(days) * (KIND_WEIGHT[t.category] ?? 1) * (1 + Math.min(dollars, 60_000) / 20_000),
    });
  }

  // strong-fit scholarships the family hasn't tracked yet, with a deadline coming up (tracked
  // ones are already in the list above through their "Apply" to-do)
  const fresh = await db.query.scholarships.findMany({
    where: and(eq(schema.scholarships.householdId, user.householdId), inArray(schema.scholarships.status, ["new"]), eq(schema.scholarships.fit, "strong")),
  });
  for (const s of fresh) {
    const days = s.deadline ? daysFromToday(s.deadline) : null;
    if (days == null || days < 0 || days > 45) continue;
    const dollars = s.amountMax ?? s.amountMin ?? 0;
    out.push({
      key: `scholarship:${s.id}`,
      title: `Decide on the ${s.name.replace(/ scholarship$/i, "")} scholarship`,
      why: [
        `A strong fit${s.fitReason ? `: ${s.fitReason.replace(/\.$/, "")}` : ""}.`,
        dueWords(days, s.deadline),
        dollars ? `Worth up to ${money(dollars)}.` : "",
        "Add it to your scholarships to put it on the game plan, or skip it.",
      ]
        .filter(Boolean)
        .join(" "),
      href: `/scholarships?show=all#s-${s.id}`,
      score: urgency(days) * 1.5 * (1 + Math.min(dollars, 60_000) / 20_000),
    });
  }

  return out.sort((a, b) => b.score - a.score);
}

/**
 * Today's pick for this person, chosen once and kept all day. There's no "Done" on it: it's done
 * when the thing itself is (checked off on the plan, tracked or skipped on Scholarships, the
 * walkthrough finished). If someone else in the family did it, this person gets the next pick.
 */
export async function todaysFocus(user: User) {
  const db = await getDb();
  const day = todayIso();
  const mine = and(eq(schema.dailyFocus.userId, user.id), eq(schema.dailyFocus.day, day));
  let existing = await db.query.dailyFocus.findFirst({ where: mine });
  const candidates = await focusCandidates(user);
  if (existing && !existing.doneAt) {
    const by = await settledBy(user, existing.key);
    if (by === "me") {
      [existing] = await db.update(schema.dailyFocus).set({ doneAt: new Date() }).where(mine).returning();
    } else if (by === "someone") {
      const top = candidates.find((c) => c.key !== existing!.key);
      if (top) [existing] = await db.update(schema.dailyFocus).set({ key: top.key, title: top.title, why: top.why, href: top.href }).where(mine).returning();
      else {
        await db.delete(schema.dailyFocus).where(mine);
        return { focus: null, next: [], streak: await streak(user.id) };
      }
    }
  }
  const kept = existing;
  if (kept) return { focus: kept, next: candidates.filter((c) => c.key !== kept.key).slice(0, 2), streak: await streak(user.id) };
  const top = candidates[0];
  if (!top) return { focus: null, next: [], streak: await streak(user.id) };
  const row = { userId: user.id, day, key: top.key, title: top.title, why: top.why, href: top.href };
  await db.insert(schema.dailyFocus).values(row).onConflictDoNothing();
  const focus = (await db.query.dailyFocus.findFirst({ where: mine }))!;
  return { focus, next: candidates.slice(1, 3), streak: await streak(user.id) };
}

/** Whether a pick's thing got done since it was picked, and by this person or someone else. */
async function settledBy(user: User, key: string): Promise<"me" | "someone" | null> {
  const db = await getDb();
  const [kind, id] = key.split(":");
  if (kind === "task" && id) {
    const t = await db.query.tasks.findFirst({ where: and(eq(schema.tasks.id, id), eq(schema.tasks.householdId, user.householdId)) });
    if (!t) return "someone";
    return t.done ? (t.doneById === user.id ? "me" : "someone") : null;
  }
  if (kind === "scholarship" && id) {
    // "Decide on X": decided once it's off "new", tracked or set aside
    const s = await db.query.scholarships.findFirst({ where: and(eq(schema.scholarships.id, id), eq(schema.scholarships.householdId, user.householdId)) });
    if (!s) return "someone";
    if (s.status === "new") return null;
    const last = await db.query.changeLog.findFirst({
      where: and(eq(schema.changeLog.householdId, user.householdId), eq(schema.changeLog.entity, "scholarship"), eq(schema.changeLog.entityId, s.id)),
      orderBy: [desc(schema.changeLog.createdAt)],
    });
    return (s.trackedById ?? last?.userId) === user.id ? "me" : "someone";
  }
  if (key === "profile") return (await getStudentProfile(user.id))?.completedAt ? "me" : null;
  if (key === "family") {
    const fam = await db.query.familyProfiles.findFirst({ where: eq(schema.familyProfiles.householdId, user.householdId) });
    if (!fam?.data.annualBudget && !fam?.data.incomeBand) return null;
    return fam.updatedById === user.id ? "me" : "someone";
  }
  return null;
}

/** Days in a row (ending today or yesterday) that the day's one thing got done. */
export async function streak(userId: string): Promise<number> {
  const db = await getDb();
  const rows = await db.query.dailyFocus.findMany({ where: eq(schema.dailyFocus.userId, userId), orderBy: [desc(schema.dailyFocus.day)], limit: 120 });
  const done = new Set(rows.filter((r) => r.doneAt).map((r) => r.day));
  let n = 0;
  const d = new Date(`${todayIso()}T12:00:00Z`);
  if (!done.has(d.toISOString().slice(0, 10))) d.setUTCDate(d.getUTCDate() - 1); // today not done yet doesn't break it
  while (done.has(d.toISOString().slice(0, 10))) {
    n++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return n;
}
