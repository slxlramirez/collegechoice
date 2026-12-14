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
  support: number; // family support per year (529 + planned payment), when this viewer may see it (else 0)
  afterAid: number | null; // the gap before family support: cost minus aid and outside scholarships
  legacy: boolean; // a parent graduated from here (family profile); everyone sees it
  gap: number | null; // what's left per year after merit, financial aid, outside scholarships and family support: the number to close
  nextDeadline: { date: string; title: string } | null;
  researchStatus: string | null;
};

/**
 * The gap: published cost of attendance per year minus known merit aid and financial aid
 * (need-based grants + work-study), minus outside scholarships already won (they go with him to
 * any school), minus family support each year: the 529 plus what the parents plan to pay (pass it
 * in `outside` too; see familySupportFor). Loans don't close it; they're money the family pays back.
 * Null when the cost isn't known yet.
 */
export function gapOf(cost: number | null, merit: number, needAid: number, outside = 0): number | null {
  return cost == null ? null : Math.max(0, cost - merit - needAid - outside);
}

/**
 * Family support: what the parents put toward each year, the 529's yearly amount plus what they
 * plan to pay from income and other savings (annualBudget). It closes the gap like aid does.
 *
 * Parents always see it, itemized. The student sees it only when a parent ticks "share family
 * support", and then only as one combined yearly number (from529, planned, plan name and balance
 * stay 0/blank). Families who shared the 529 before shareSupport existed keep sharing just the 529
 * until they save the switch; the planned payment needs its own yes.
 */
export type FamilySupport = {
  perYear: number; // what comes off every gap for this viewer (0 when not theirs to see)
  from529: number; // parents only
  planned: number; // parents only: what they plan to pay per year from income and other savings
  planName: string; // parents only
  balance: number; // parents only: the 529 balance
  shared: boolean; // a parent shares family support with the student
  itemized: boolean; // this viewer may see the parts (parents)
};

export async function familySupportFor(householdId: string, viewer: { role: string }): Promise<FamilySupport> {
  return supportFrom(await getFamilyProfile(householdId), viewer);
}

function supportFrom(f: FamilyProfileData, viewer: { role: string }): FamilySupport {
  const from529 = perYear529(f);
  const planned = Math.round(f.annualBudget ?? 0);
  const shared = f.shareSupport === true;
  if (viewer.role === "parent") {
    return { perYear: from529 + planned, from529, planned, planName: f.plan529Name ?? "", balance: f.savings529 ?? 0, shared, itemized: true };
  }
  const visible = ((f.shareSupport ?? f.share529) === true ? from529 : 0) + (shared ? planned : 0);
  return { perYear: visible, from529: 0, planned: 0, planName: "", balance: 0, shared, itemized: false };
}

/** Everything the schools table and map need, in one pass. Family support counts only if this viewer may see it. */
export async function loadSchoolRows(householdId: string, viewer: { role: string }): Promise<SchoolRow[]> {
  const db = await getDb();
  const [outside, family] = await Promise.all([outsideAidPerYear(householdId), getFamilyProfile(householdId)]);
  const support = supportFrom(family, viewer).perYear;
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
      support,
      afterAid: gapOf(s.profile?.facts.costOfAttendance ?? null, a?.merit ?? 0, a?.need ?? 0, outside),
      legacy: isLegacySchool(s.name, family.parentColleges),
      gap: gapOf(s.profile?.facts.costOfAttendance ?? null, a?.merit ?? 0, a?.need ?? 0, outside + support),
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
