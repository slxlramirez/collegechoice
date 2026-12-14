import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { SchoolStatus } from "@/db/schema";
import { todayIso } from "./format";
import { getFamilyProfile } from "./profile";
import { isLegacySchool } from "./legacy";
import { perYear529, type FamilyProfileData } from "./profile-schema";
import { outsideAidPerYear } from "./scholarships";

export type SchoolRow = {
  id: string;
  name: string;
  program: string;
  city: string;
  state: string;
  website: string;
  status: SchoolStatus;
  image: "icon" | "logo" | null;
  latitude: number | null;
  longitude: number | null;
  merit: number; // known merit aid, $/yr
  needAid: number; // known need-based grants + work-study, $/yr
  costOfAttendance: number | null;
  savings: number; // the family 529's yearly amount, when this viewer may see it (else 0)
  legacy: boolean; // a parent graduated from here (family profile); everyone sees it
  gap: number | null; // what's left per year after merit, financial aid, outside scholarships and the 529: the number to close
  nextDeadline: { date: string; title: string } | null;
  researchStatus: string | null;
};

/**
 * The gap: published cost of attendance per year minus known merit aid and financial aid
 * (need-based grants + work-study), minus outside scholarships already won (they go with him to
 * any school), minus what the family 529 covers each year (pass it in `outside` too; see
 * savingsFor). Loans don't close it; they're money the family pays back.
 * Null when the cost isn't known yet.
 */
export function gapOf(cost: number | null, merit: number, needAid: number, outside = 0): number | null {
  return cost == null ? null : Math.max(0, cost - merit - needAid - outside);
}

export type Savings = { perYear: number; planName: string; shared: boolean; balance: number };

/**
 * The family 529 as this viewer sees it. Parents always see it; the student sees it (folded into
 * their gap numbers) only when a parent has ticked "share with the student". Otherwise perYear is 0.
 */
export async function savingsFor(householdId: string, viewer: { role: string }): Promise<Savings> {
  return savingsFrom(await getFamilyProfile(householdId), viewer);
}

function savingsFrom(f: FamilyProfileData, viewer: { role: string }): Savings {
  const shared = f.share529 === true;
  const visible = viewer.role === "parent" || shared;
  const parent = viewer.role === "parent";
  // a shared 529 gives the student its yearly amount only; the plan and balance stay with the parents
  return { perYear: visible ? perYear529(f) : 0, planName: parent ? (f.plan529Name ?? "") : "", shared, balance: parent ? (f.savings529 ?? 0) : 0 };
}

/** Everything the schools table and map need, in one pass. The 529 counts only if this viewer may see it. */
export async function loadSchoolRows(householdId: string, viewer: { role: string }): Promise<SchoolRow[]> {
  const db = await getDb();
  const [outside, family] = await Promise.all([outsideAidPerYear(householdId), getFamilyProfile(householdId)]);
  const savings = savingsFrom(family, viewer).perYear;
  const [schools, images, aid, deadlines] = await Promise.all([
    db.query.schools.findMany({ where: eq(schema.schools.householdId, householdId), orderBy: [asc(schema.schools.name)] }),
    db
      .select({ schoolId: schema.schoolImages.schoolId, kind: schema.schoolImages.kind })
      .from(schema.schoolImages)
      .innerJoin(schema.schools, eq(schema.schools.id, schema.schoolImages.schoolId))
      .where(eq(schema.schools.householdId, householdId)),
    db
      .select({
        schoolId: schema.awards.schoolId,
        merit: sql<number>`coalesce(sum(${schema.awards.annualAmount}) filter (where ${schema.awards.kind} = 'merit'), 0)::int`,
        need: sql<number>`coalesce(sum(${schema.awards.annualAmount}) filter (where ${schema.awards.kind} in ('need', 'work_study')), 0)::int`,
      })
      .from(schema.awards)
      .where(eq(schema.awards.householdId, householdId))
      .groupBy(schema.awards.schoolId),
    db
      .select({
        schoolId: schema.tasks.schoolId,
        date: sql<string>`min(${schema.tasks.dueDate})::text`,
      })
      .from(schema.tasks)
      .where(
        and(
          eq(schema.tasks.householdId, householdId),
          eq(schema.tasks.done, false),
          sql`${schema.tasks.dueDate} >= ${todayIso()}::date`,
        ),
      )
      .groupBy(schema.tasks.schoolId),
  ]);

  // titles for each school's next deadline
  const nextTitles = new Map<string, string>();
  const withDates = deadlines.filter((d) => d.schoolId && d.date);
  if (withDates.length) {
    const rows = await db.query.tasks.findMany({
      where: and(eq(schema.tasks.householdId, householdId), eq(schema.tasks.done, false)),
    });
    for (const d of withDates) {
      const t = rows.find((r) => r.schoolId === d.schoolId && r.dueDate === d.date);
      if (t) nextTitles.set(d.schoolId!, t.title);
    }
  }

  return schools.map((s) => {
    const kinds = images.filter((i) => i.schoolId === s.id).map((i) => i.kind);
    const a = aid.find((x) => x.schoolId === s.id);
    const d = deadlines.find((x) => x.schoolId === s.id && x.date);
    return {
      id: s.id,
      name: s.name,
      program: s.program,
      city: s.city,
      state: s.state,
      website: s.website,
      status: s.status,
      image: kinds.includes("icon") ? "icon" : kinds.includes("logo") ? "logo" : null,
      latitude: s.latitude,
      longitude: s.longitude,
      merit: a?.merit ?? 0,
      needAid: a?.need ?? 0,
      costOfAttendance: s.profile?.facts.costOfAttendance ?? null,
      savings,
      legacy: isLegacySchool(s.name, family.parentColleges),
      gap: gapOf(s.profile?.facts.costOfAttendance ?? null, a?.merit ?? 0, a?.need ?? 0, outside + savings),
      nextDeadline: d ? { date: d.date, title: nextTitles.get(s.id) ?? "" } : null,
      researchStatus: s.researchStatus,
    };
  });
}

export type SchoolBadge = { id: string; name: string; image: "icon" | "logo" | null };

/** id → name and which image to show, for labeling to-dos and scholarships with their school. */
export async function loadSchoolBadges(householdId: string): Promise<Map<string, SchoolBadge>> {
  const db = await getDb();
  const [schools, images] = await Promise.all([
    db.query.schools.findMany({ where: eq(schema.schools.householdId, householdId), orderBy: [asc(schema.schools.name)] }),
    db.select({ schoolId: schema.schoolImages.schoolId, kind: schema.schoolImages.kind }).from(schema.schoolImages),
  ]);
  return new Map(
    schools.map((s) => {
      const kinds = images.filter((i) => i.schoolId === s.id).map((i) => i.kind);
      return [s.id, { id: s.id, name: s.name, image: kinds.includes("icon") ? "icon" : kinds.includes("logo") ? "logo" : null }];
    }),
  );
}
