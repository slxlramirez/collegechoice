import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { User } from "@/db/schema";
import { focusWhy, lastCall, outsideStakes, pressureOf, weigh, type RockItem } from "./big-rocks";
import { loadRockItems } from "./big-rocks-data";
import { daysFromToday, money, shortDate, todayIso } from "./format";
import { addDays, daysBetween } from "./roadmap";
import { getFamilyProfile, getStudentProfile } from "./profile";

// "If you do nothing else today, do this." One pick per person per day from that person's own
// to-dos, scholarship deadlines and setup steps, weighed the way big-rocks.ts weighs everything:
// what's lost if it's missed, whether the date is the school's own, and how far into its prep time
// we are. Not simply what's due next. No AI: it's instant and free, and the reason is written from
// the facts.

export type FocusCandidate = { key: string; title: string; why: string; href: string; score: number };

function dueWords(days: number | null, date: string | null): string {
  if (days == null || !date) return "";
  if (days === 0) return "It's due today.";
  if (days === 1) return "It's due tomorrow.";
  return `It's due ${shortDate(date)}, ${days} days from now.`;
}

export async function focusCandidates(user: User, rockItems?: RockItem[]): Promise<FocusCandidate[]> {
  const db = await getDb();
  const out: FocusCandidate[] = [];
  const isStudent = user.role === "student";
  const today = todayIso();

  // Setup steps that make everything else smarter: ahead of anything whose time hasn't come, behind
  // a big rock that's already in its prep window.
  if (isStudent) {
    const p = await getStudentProfile(user.id);
    if (!p?.completedAt) {
      out.push({ key: "profile", title: "Finish your profile walkthrough", why: "About ten minutes. It's how the app finds scholarships that fit you specifically.", href: "/onboarding", score: 9 });
    }
  } else {
    const fam = await getFamilyProfile(user.householdId);
    if (!fam.annualBudget && !fam.incomeBand) {
      out.push({ key: "family", title: "Fill in the family profile", why: "Two minutes. Your budget and merit-first preference sharpen every scholarship match and the aid outlook.", href: "/onboarding", score: 6 });
    }
  }

  // My to-dos (mine or shared). A to-do whose day to begin is more than a month off can wait.
  const items = rockItems ?? (await loadRockItems(user.householdId, today));
  for (const it of items) {
    if (!it.taskId || (it.owner !== "both" && it.owner !== user.role)) continue;
    if (it.begin && daysBetween(today, it.begin) > 30) continue;
    const score = weigh(it, today) * lastCall(it, today);
    if (score <= 0) continue;
    out.push({ key: `task:${it.taskId}`, title: it.kind === "outside" ? `Apply: ${it.title}` : it.title, why: focusWhy(it, today), href: it.href, score });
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
    const stakes = outsideStakes(dollars);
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
      // weighed as the application it would become, a little behind ones already decided on
      score: 0.8 * stakes * 1.3 * pressureOf({ kind: "outside", due: s.deadline, begin: addDays(s.deadline!, -14), firm: true, stakes }, today).value,
    });
  }

  return out.sort((a, b) => b.score - a.score);
}

/**
 * Today's pick for this person, chosen once and kept all day. There's no "Done" on it: it's done
 * when the thing itself is (checked off on the plan, tracked or skipped on Scholarships, the
 * walkthrough finished). If someone else in the family did it, this person gets the next pick.
 */
export async function todaysFocus(user: User, rockItems?: RockItem[]) {
  const db = await getDb();
  const day = todayIso();
  const mine = and(eq(schema.dailyFocus.userId, user.id), eq(schema.dailyFocus.day, day));
  let existing = await db.query.dailyFocus.findFirst({ where: mine });
  const candidates = await focusCandidates(user, rockItems);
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
