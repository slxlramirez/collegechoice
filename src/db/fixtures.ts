import "server-only";
import { getDb, schema } from "@/db";
import type { Role } from "@/db/schema";
import type { FamilyProfileData, StudentProfileData } from "@/lib/profile-schema";
import type { Recommendations } from "@/lib/recommendations-schema";
import type { SchoolProfile } from "@/lib/research-schema";

// Test data for local development. Uses the reserved `.test` domain so
// nothing here can ever be a real address. As features land (student
// profile, schools, aid), add their fixture rows here so every screen has
// realistic data after a reset.

export const FIXTURE_HOUSEHOLD = { id: "fixture-household", name: "The Example Family" };

type FixtureUser = { id: string; email: string; name: string; role: Role; joined: boolean; note: string };

export const FIXTURE_USERS: FixtureUser[] = [
  {
    id: "fixture-parent",
    email: "parent@example.test",
    name: "Pat Example",
    role: "parent",
    joined: true,
    note: "Parent: sees everything, including finances",
  },
  {
    id: "fixture-student",
    email: "student@example.test",
    name: "Sam Example",
    role: "student",
    joined: true,
    note: "Student: no finances",
  },
  {
    id: "fixture-parent-2",
    email: "parent2@example.test",
    name: "Jordan Example",
    role: "parent",
    joined: false,
    note: "Second parent, invite still pending",
  },
];

/** A complete research profile with example numbers (not researched), so school pages render. */
function exampleProfile(name: string, costOfAttendance: number, tuition: number, merit: { name: string; amount: string }): SchoolProfile {
  return {
    summary: `${name}: example research for local development, not real figures.`,
    facts: {
      setting: null,
      undergradEnrollment: null,
      acceptanceRatePercent: null,
      costOfAttendance,
      costOfAttendanceNote: "Example figure",
      tuition,
      averageNetPrice: null,
      testPolicy: null,
    },
    applicationDeadlines: [{ round: "Regular Decision", date: "2027-01-15", decisionBy: "2027-04-01", notes: "" }],
    financialAid: { formsRequired: ["FAFSA", "CSS Profile"], priorityDeadline: "2027-02-01", notes: "", aidUrl: null, netPriceCalculatorUrl: null },
    scholarships: [{ name: merit.name, kind: "merit", amount: merit.amount, deadline: null, automatic: true, howToApply: "Considered with admission.", url: null }],
    programNotes: "",
    tasks: [],
    sources: [],
  };
}

export const FIXTURE_SCHOOLS = [
  { id: "fixture-school-1", name: "Rice University", program: "", city: "Houston", state: "TX", website: "https://www.rice.edu/", status: "admitted" as const, notes: "Loved the residential colleges on the visit.", addedById: "fixture-student", profile: exampleProfile("Rice University", 82000, 62000, { name: "Trustee Distinction Scholarship", amount: "Up to $20,000/yr" }) },
  { id: "fixture-school-2", name: "Purdue University", program: "College of Engineering", city: "West Lafayette", state: "IN", website: "https://www.purdue.edu/", status: "applied" as const, notes: "", addedById: "fixture-parent", profile: exampleProfile("Purdue University", 49000, 31000, { name: "Presidential Scholarship", amount: "$4,000–$12,000/yr" }) },
  { id: "fixture-school-3", name: "Baylor University", program: "", city: "Waco", state: "TX", website: "https://www.baylor.edu/", status: "considering" as const, notes: "", addedById: "fixture-student", profile: exampleProfile("Baylor University", 76000, 56000, { name: "Regents Gold Scholarship", amount: "Up to $26,000/yr" }) },
].map((s) => ({ ...s, researchStatus: "done" as const, researchedAt: new Date("2026-12-01T12:00:00Z") }));

/**
 * Parents' family profile: a 529 ($15k/yr), a planned $30k/yr and a $10k/yr Parent PLUS, not
 * shared with the student. With Sam's maxed loan, Rice and Purdue close (Payback unlocks for the
 * parents) and Baylor doesn't.
 */
export const FIXTURE_FAMILY: FamilyProfileData = {
  aidPreference: "both",
  incomeBand: "100_150k",
  annualBudget: 30000,
  savings529: 60000,
  plan529Name: "Texas College Savings Plan",
  kidsInCollege: 1,
  parentPlus: true,
  parentPlusPerYear: 10000,
};

/** Sam's profile, started (the walkthrough isn't finished) with the federal loan maxed. */
export const FIXTURE_STUDENT_PROFILE: StudentProfileData = {
  preferredName: "Sam",
  gradYear: 2027,
  majors: "Mechanical engineering",
  studentLoan: "max",
};

/** Example pay by program (not real figures), for the Payback forecast. */
export const FIXTURE_EARNINGS = [
  { id: "fixture-earn-1", schoolId: "fixture-school-1", field: "Mechanical Engineering", medianEarnings: 95000, yearsAfter: 4 },
  { id: "fixture-earn-2", schoolId: "fixture-school-2", field: "Mechanical Engineering", medianEarnings: 82000, yearsAfter: 4 },
  { id: "fixture-earn-3", schoolId: "fixture-school-2", field: "Mechanical Engineering Technology", medianEarnings: 64000, yearsAfter: 4 },
  { id: "fixture-earn-4", schoolId: "fixture-school-3", field: "Mechanical Engineering", medianEarnings: 78000, yearsAfter: 4 },
].map((e) => ({ ...e, credential: "Bachelor's", source: "Example data", url: "" }));

/**
 * An aid outlook. Gap estimates count aid only (the page takes family support off). Two lines
 * mention family money on purpose (Rice's outlook and an action), so the student view's
 * redaction (lib/outlook-privacy.ts) has something to hide.
 */
export const FIXTURE_OUTLOOK: Recommendations = {
  summary: "Rice is already the closest to affordable thanks to two big awards. With your $30k a year and the 529, Rice leaves very little to find.",
  schools: [
    {
      school: "Rice University",
      outlook: "Rice has met most of the cost already with merit and a grant. A small increase is possible on appeal if family income has changed.",
      likelyMoreMerit: "None expected; Rice rarely adds merit after the first offer.",
      needAidOutlook: "At a $100k–$150k income, the grant is likely near its ceiling.",
      estimatedGapLow: 45500,
      estimatedGapHigh: 49500,
      actions: ["Confirm the Trustee scholarship's 3.0 GPA renewal", "File an aid appeal with the 2026 tax return"],
    },
    {
      school: "Purdue University",
      outlook: "Purdue's merit decisions come in March; engineering admits with Sam's scores often get the Presidential award.",
      likelyMoreMerit: "Presidential Scholarship, $4,000–$12,000/yr, automatic with admission.",
      needAidOutlook: "Little need-based aid for out-of-state families.",
      estimatedGapLow: 39000,
      estimatedGapHigh: 49000,
      actions: ["Send the final transcript in January"],
    },
    {
      school: "Baylor University",
      outlook: "Baylor's merit tiers move with test scores, so the new SAT could change the offer a lot.",
      likelyMoreMerit: "Regents Gold, up to $26,000/yr, if the new SAT lands in the top tier.",
      needAidOutlook: "Some Baylor grant is possible; the CSS Profile decides it.",
      estimatedGapLow: 50000,
      estimatedGapHigh: 76000,
      actions: ["Send the updated SAT score", "Apply by the Jan 15 scholarship deadline"],
    },
  ],
  topScholarships: [{ name: "Engineering Honors Award", why: "Large and likely given the profile", deadline: "2027-01-15" }],
  watchOuts: ["Rice's Trustee scholarship needs a 3.0 every year."],
};

export const FIXTURE_AWARDS = [
  { id: "fixture-award-1", schoolId: "fixture-school-1", kind: "merit" as const, name: "Trustee Distinction Scholarship", annualAmount: 20000, years: 4, notes: "Keep a 3.0 GPA" },
  { id: "fixture-award-2", schoolId: "fixture-school-1", kind: "need" as const, name: "Rice Investment grant", annualAmount: 12500, years: 4, notes: "" },
  { id: "fixture-award-3", schoolId: "fixture-school-1", kind: "loan" as const, name: "Federal Direct Loan", annualAmount: 5500, years: 1, notes: "" },
];

function inDays(n: number): string {
  return new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
}

export const FIXTURE_TASKS = () => [
  { id: "fixture-task-1", schoolId: "fixture-school-2", title: "Submit FAFSA (2027-28)", detail: "Purdue's priority date. Use the FSA ID for the parent and the student.", dueDate: inDays(-2), category: "financial_aid" as const, owner: "parent" as const, url: "https://studentaid.gov/h/apply-for-aid/fafsa", source: "manual" as const },
  { id: "fixture-task-2", schoolId: "fixture-school-3", title: "Regular Decision application", detail: "Common App plus Baylor's short answers.", dueDate: inDays(9), category: "application" as const, owner: "student" as const, url: "", source: "manual" as const },
  { id: "fixture-task-3", schoolId: null, title: "Schedule spring campus visits", detail: "", dueDate: inDays(40), category: "visit" as const, owner: "both" as const, url: "", source: "manual" as const },
  { id: "fixture-task-4", schoolId: "fixture-school-1", title: "Accept or decline the admission offer", detail: "", dueDate: null, category: "enrollment" as const, owner: "both" as const, url: "", source: "manual" as const },
];

/** Inserts the fixture family if it isn't there. Safe to call repeatedly. */
export async function seedFixtures(): Promise<void> {
  const db = await getDb();
  await db.insert(schema.households).values(FIXTURE_HOUSEHOLD).onConflictDoNothing();
  await db
    .insert(schema.users)
    .values(
      FIXTURE_USERS.map((u) => ({
        id: u.id,
        householdId: FIXTURE_HOUSEHOLD.id,
        email: u.email,
        name: u.name,
        role: u.role,
        invitedById: u.id === "fixture-parent" ? null : "fixture-parent",
        lastLoginAt: u.joined ? new Date("2026-12-01T12:00:00Z") : null,
      })),
    )
    .onConflictDoNothing();
  await db
    .insert(schema.schools)
    .values(FIXTURE_SCHOOLS.map((s) => ({ ...s, householdId: FIXTURE_HOUSEHOLD.id, updatedById: s.addedById })))
    .onConflictDoNothing();
  await db
    .insert(schema.awards)
    .values(FIXTURE_AWARDS.map((a) => ({ ...a, householdId: FIXTURE_HOUSEHOLD.id, addedById: "fixture-parent" })))
    .onConflictDoNothing();
  await db
    .insert(schema.tasks)
    .values(FIXTURE_TASKS().map((t) => ({ ...t, householdId: FIXTURE_HOUSEHOLD.id, createdById: "fixture-parent" })))
    .onConflictDoNothing();
  await db.insert(schema.familyProfiles).values({ householdId: FIXTURE_HOUSEHOLD.id, data: FIXTURE_FAMILY, updatedById: "fixture-parent" }).onConflictDoNothing();
  await db
    .insert(schema.studentProfiles)
    .values({ userId: "fixture-student", householdId: FIXTURE_HOUSEHOLD.id, data: FIXTURE_STUDENT_PROFILE, stepsDone: ["basics", "loans"] })
    .onConflictDoNothing();
  await db
    .insert(schema.programEarnings)
    .values(FIXTURE_EARNINGS.map((e) => ({ ...e, householdId: FIXTURE_HOUSEHOLD.id })))
    .onConflictDoNothing();
  await db
    .insert(schema.recommendations)
    .values({ id: "fixture-outlook", householdId: FIXTURE_HOUSEHOLD.id, data: FIXTURE_OUTLOOK, createdAt: new Date("2026-12-13T12:00:00Z") })
    .onConflictDoNothing();
}

/** Wipes ALL local data (every household, user, session, link) and reseeds. */
export async function resetToFixtures(): Promise<void> {
  const db = await getDb();
  await db.delete(schema.loginTokens);
  await db.delete(schema.households); // cascades to users and sessions
  await seedFixtures();
}
