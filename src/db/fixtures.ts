import "server-only";
import { getDb, schema } from "@/db";
import type { Role } from "@/db/schema";
import type { FamilyProfileData, StudentProfileData } from "@/lib/profile-schema";
import type { Recommendations } from "@/lib/recommendations-schema";
import type { AppealCase, InterviewAnswer } from "@/lib/appeal-case-schema";
import type { AppealLetter } from "@/lib/appeal-letter-schema";
import type { AppealAnswers, FactProposal } from "@/lib/appeal-schema";
import type { SchoolProfile } from "@/lib/research-schema";
import type { Brief, Feedback, Framing } from "@/lib/scholarship-helper-schema";

// Test data for local development. Uses the reserved `.test` domain so
// nothing here can ever be a real address. As features land (student
// profile, schools, aid), add their fixture rows here so every screen has
// realistic data after a reset.

export const FIXTURE_HOUSEHOLD = { id: "fixture-household", name: "The Example Family" };

/** A local invite code for trying the new-family flow: /start?code=KIDNEYS (works 100 times, never expires). */
export const FIXTURE_CODE = { code: "KIDNEYS", note: "Local dev: try the new-family flow", maxUses: 100 };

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

/** n days ago at mid-morning Central, for history that reads like a real season. */
function daysAgo(n: number, hour = 10): Date {
  const d = new Date(Date.now() - n * 86_400_000);
  d.setUTCHours(hour + 6, 0, 0, 0);
  return d;
}

/** When each fixture school joined the list. */
const ADDED_DAYS_AGO: Record<string, number> = { "fixture-school-1": 58, "fixture-school-2": 52, "fixture-school-3": 21, "fixture-school-4": 40 };

/** A complete research profile with example numbers (not researched), so school pages render. */
function exampleProfile(name: string, costOfAttendance: number, tuition: number, merit: { name: string; amount: string }, forms = ["FAFSA", "CSS Profile"]): SchoolProfile {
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
    applicationDeadlines: [
      { round: "Early Action", date: "2026-11-01", decisionBy: "2026-12-15", notes: "" },
      { round: "Regular Decision", date: "2027-01-15", decisionBy: "2027-04-01", notes: "" },
    ],
    financialAid: { formsRequired: forms, priorityDeadline: "2027-02-01", notes: "", aidUrl: null, netPriceCalculatorUrl: null },
    scholarships: [{ name: merit.name, kind: "merit", amount: merit.amount, deadline: null, automatic: true, howToApply: "Considered with admission.", url: null }],
    programNotes: "",
    tasks: [],
    sources: [],
  };
}

export const FIXTURE_SCHOOLS = [
  { id: "fixture-school-1", name: "Rice University", program: "", city: "Houston", state: "TX", website: "https://www.rice.edu/", status: "admitted" as const, notes: "Loved the residential colleges on the visit.", addedById: "fixture-student", profile: exampleProfile("Rice University", 82000, 62000, { name: "Trustee Distinction Scholarship", amount: "Up to $20,000/yr" }) },
  { id: "fixture-school-2", name: "Purdue University", program: "College of Engineering", city: "West Lafayette", state: "IN", website: "https://www.purdue.edu/", status: "applied" as const, notes: "", addedById: "fixture-parent", profile: exampleProfile("Purdue University", 49000, 31000, { name: "Presidential Scholarship", amount: "$4,000–$12,000/yr" }, ["FAFSA"]) },
  { id: "fixture-school-3", name: "Baylor University", program: "", city: "Waco", state: "TX", website: "https://www.baylor.edu/", status: "considering" as const, notes: "", addedById: "fixture-student", profile: exampleProfile("Baylor University", 76000, 56000, { name: "Regents Gold Scholarship", amount: "Up to $26,000/yr" }) },
  { id: "fixture-school-4", name: "Texas A&M University", program: "College of Engineering", city: "College Station", state: "TX", website: "https://www.tamu.edu/", status: "admitted" as const, notes: "", addedById: "fixture-student", profile: exampleProfile("Texas A&M University", 33000, 13500, { name: "President's Endowed Scholarship", amount: "$4,000/yr" }, ["FAFSA"]) },
].map((s) => ({ ...s, createdAt: daysAgo(ADDED_DAYS_AGO[s.id]), researchStatus: "done" as const, researchedAt: new Date("2026-12-01T12:00:00Z") }));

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

/**
 * A special-circumstances packet for the Example family (all made up): the story in a parent's
 * words, the walkthrough answers, one interview answer and a fact waiting to be accepted.
 */
export const FIXTURE_APPEAL_ANSWERS: AppealAnswers = {
  healthLimitsWork: "yes",
  whoAffected: "Jordan",
  since: "2016",
  workImpact: "part_time",
  medicalCostsPerYear: 9400,
  incomeByYear: [
    { year: 2023, agi: 118000 },
    { year: 2024, agi: 141000, note: "Jordan worked full-time January to April" },
    { year: 2025, agi: 121000 },
  ],
};

export const FIXTURE_APPEAL_STORY = `Jordan has had a chronic autoimmune condition since 2016. Most days you wouldn't know, but it takes a monthly infusion and Jordan can only work part-time. In 2024 Jordan tried a full-time office job, the flares came back within weeks and the doctor said to stop, so that lasted four months. I'm the only earner in the house and I also do bookkeeping for two small businesses on weekends.

We hit our insurance out-of-pocket maximum every single year. We've lived in the same small house since 2009 and paid it off early so we could manage on my pay. We drive old cars. We've saved, but that money is what we'd live on if Jordan got worse or I lost my job, and with the market the way it is that worries me. We're not poor and we're grateful for what we have. Sam's 529 will all go to college.`;

export const FIXTURE_APPEAL_INTERVIEW = (): InterviewAnswer[] => [
  { id: "medical-total-2025", question: "What did you pay out of pocket for medical costs in 2025, including premiums?", why: "The medical request needs one yearly figure.", answer: "$9,400 out of pocket, plus $5,200 in premiums.", answeredAt: daysAgo(3).toISOString() },
];

export const FIXTURE_APPEAL_PROPOSALS: FactProposal[] = [
  { id: "fixture-fact-1", field: "agi", year: "2022", value: "112500", source: "2022-return.pdf", quote: "Line 11: 112,500", status: "proposed" },
];

/** The case built from that packet: one argument, three claims, three requests, a conflict and two open questions. */
export const FIXTURE_APPEAL_CASE: AppealCase = {
  argument: "The second full-time salary is missing for a medical reason, and the family's savings and paid-off house stand in for it.",
  formsRead: "A family that chose to live on one full-time income and saved the surplus.",
  points: [
    { point: "Jordan's four months of full-time work in 2024", verdict: "lead", why: "Recent, dated and on the tax return. It shows the second salary was tried and had to stop." },
    { point: "Out-of-pocket maximum reached every year", verdict: "keep", why: "Unreimbursed medical cost is the adjustment aid offices grant most readily. State the yearly figure." },
    { point: "Weekend bookkeeping", verdict: "keep", why: "It shows one person is already working two jobs, which answers why the family doesn't simply earn more." },
    { point: "Same house since 2009, paid off early", verdict: "keep", why: "Reads as wealth on its own. Framed as housing one income can carry, it supports the home equity request." },
    { point: "\"I'm the only earner\"", verdict: "reword", why: "Jordan works part-time, so say the only full-time earner. The forms will show Jordan's pay anyway." },
    { point: "Old cars", verdict: "cut", why: "It moves no number." },
    { point: "Worry about the market", verdict: "cut", why: "Every family could say it, and aid offices don't adjust for risk." },
  ],
  claims: [
    {
      id: "second-salary",
      kind: "health_limits_work",
      statement: "Jordan's condition limits work to part-time: a return to full-time work in 2024 ended after four months on a doctor's advice.",
      strength: "moderate",
      proofs: [
        { key: "physician_letter", mustSay: "The condition since 2016, the monthly infusion, the flares during full-time work in 2024, and the advice on how much Jordan can work.", need: "required" },
        { key: "work_attempt", mustSay: "Jordan's 2024 W-2 and the January start and April end dates.", need: "required" },
        { key: "tax_return", mustSay: "2023 through 2025, showing income rise in 2024 and fall back.", need: "required" },
      ],
    },
    {
      id: "medical-costs",
      kind: "medical_costs",
      statement: "The family reaches its health plan's out-of-pocket maximum every year: $9,400 in 2025, plus $5,200 in premiums.",
      strength: "strong",
      proofs: [
        { key: "medical_costs", mustSay: "The out-of-pocket maximum met in 2023, 2024 and 2025.", need: "required" },
        { key: "plan_summary", mustSay: "The plan's out-of-pocket maximum.", need: "required" },
        { key: "premium_records", mustSay: "$5,200 in premiums for 2025, on its own line.", need: "required" },
      ],
    },
    {
      id: "one-income",
      kind: "single_income",
      statement: "One full-time income carries the household, and the house was paid off so that it could.",
      strength: "moderate",
      proofs: [
        { key: "property_record", mustSay: "The 2009 purchase.", need: "required" },
        { key: "account_statements", mustSay: "Non-retirement savings, to back the reserve figure.", need: "optional" },
      ],
    },
  ],
  requests: [
    { key: "medical_expenses", claimIds: ["medical-costs"], basis: "The cost recurs every year and is documented by the insurer.", figure: "$14,600 a year: $9,400 out of pocket plus $5,200 in premiums." },
    { key: "home_equity", claimIds: ["one-income", "second-salary"], basis: "The house is paid off so one income can carry the family. Borrowing against it would bring back the payment they removed.", figure: "Missing: the home's value." },
    { key: "savings_reserve", claimIds: ["second-salary", "one-income"], basis: "No second salary would replace Pat's income, so part of the savings is the family's reserve.", figure: "Missing: a bounded figure, such as two years of household costs." },
  ],
  conflicts: [
    {
      id: "only-earner",
      what: "\"I'm the only earner\" isn't true as written",
      sources: "Your story says only earner; your answers say Jordan works part-time.",
      fix: "The letter then matches the W-2s an officer will read next to it.",
      kind: "wording",
      said: "I'm the only earner",
      suggest: "I am the only full-time earner. Jordan works part-time, at the pace the condition allows.",
      ask: "",
      options: [],
    },
    {
      id: "purchase-year",
      what: "Two different years for when you bought the house",
      sources: "Your story says 2009; the county record you uploaded says 2008.",
      fix: "One wrong date gives an officer a reason to doubt the rest.",
      kind: "choice",
      said: "",
      suggest: "",
      ask: "",
      options: ["2008, as the county record says", "2009, and the record is of something else"],
    },
  ],
  questions: [
    { id: "home-value", question: "About what is the house worth today?", why: "It sizes the home equity request, which may be the largest number at schools that use the CSS Profile.", decides: "request" },
    { id: "reserve-basis", question: "What does the household spend in a year, not counting college?", why: "A savings request needs a bounded figure. Two years of household costs is a basis an office can accept.", decides: "request" },
  ],
  leaveOut: ["Jordan's full infusion records. The physician's letter states the treatment in one line."],
  facts: [],
};

/** The letter drafted from that case. The two figures the case is still missing are left as gaps to fill in. */
export const FIXTURE_APPEAL_LETTER: AppealLetter = {
  subject: "Request for a professional judgment review: special circumstances",
  opening:
    "We are the parents of Sam Example, an applicant for the fall. We are writing to ask that you review our aid application using professional judgment, because our family lives on one full-time income for a medical reason that the forms have no place to show.",
  body: [
    "Jordan has had a chronic autoimmune condition since 2016 and receives a monthly infusion for it. In January 2024 Jordan returned to full-time work. The symptoms returned within weeks, and in April Jordan stopped on a physician's advice. That is why our 2024 income is higher than the years on either side of it: $118,000 in 2023, $141,000 in 2024 and $121,000 in 2025. Jordan now works part-time, at the pace the condition allows. The enclosed physician's letter describes the condition and how much work is advisable.",
    "Pat is our only full-time earner and also keeps books for two small businesses on weekends. We bought our house in 2009 and paid it off early so that one income could carry the household. Our savings are what we would live on if that income stopped, because there is no second full-time salary to fall back on.",
  ],
  requests: [
    {
      key: "medical_expenses",
      paragraph:
        "We ask that you allow our recurring unreimbursed medical costs. We reach our health plan's out-of-pocket maximum every year. In 2025 we paid $9,400 out of pocket and $5,200 in premiums, $14,600 in all. The insurer's year-end statements, the plan summary and our premium records are enclosed.",
    },
    {
      key: "home_equity",
      paragraph:
        "We ask that you exclude or cap the equity in our home. It is worth about [[the home's value]] and has no mortgage, which is what lets one income cover our housing. Borrowing against it would bring back the payment we removed, on an income that cannot be raised. The county property record is enclosed.",
    },
    {
      key: "savings_reserve",
      paragraph:
        "We ask that you protect [[a reserve figure, such as two years of household costs]] of our non-retirement savings as a reserve. Because Jordan cannot work full-time, these savings stand in for the second salary a family would otherwise rely on if Pat's income were interrupted. Account statements are available on request.",
    },
  ],
  closing: "Thank you for considering this. We would be glad to send anything else that would help, or to talk it through by phone.",
  check: ["The home's value, once you have an estimate.", "The reserve figure and its basis.", "The January and April 2024 dates against Jordan's offer letter and W-2."],
};

function inDays(n: number): string {
  return new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
}

export const FIXTURE_TASKS = () => [
  { id: "fixture-task-1", schoolId: "fixture-school-2", title: "Submit FAFSA (2027-28)", detail: "Purdue's priority date. Use the FSA ID for the parent and the student.", dueDate: inDays(-2), category: "financial_aid" as const, owner: "parent" as const, url: "https://studentaid.gov/h/apply-for-aid/fafsa", source: "manual" as const },
  { id: "fixture-task-2", schoolId: "fixture-school-3", title: "Regular Decision application", detail: "Common App plus Baylor's short answers.", dueDate: inDays(9), category: "application" as const, owner: "student" as const, url: "", source: "manual" as const },
  { id: "fixture-task-3", schoolId: null, title: "Schedule spring campus visits", detail: "", dueDate: inDays(40), category: "visit" as const, owner: "both" as const, url: "", source: "manual" as const },
  { id: "fixture-task-4", schoolId: "fixture-school-1", title: "Accept or decline the admission offer", detail: "", dueDate: null, category: "enrollment" as const, owner: "both" as const, url: "", source: "manual" as const },
  { id: "fixture-task-5", schoolId: null, title: "Ask two teachers for recommendation letters", detail: "", dueDate: inDays(-45), category: "application" as const, owner: "student" as const, url: "", source: "manual" as const, done: true, doneById: "fixture-student", doneAt: daysAgo(48) },
  { id: "fixture-task-6", schoolId: "fixture-school-1", title: "Send SAT scores", detail: "", dueDate: inDays(-44), category: "testing" as const, owner: "student" as const, url: "", source: "manual" as const, done: true, doneById: "fixture-student", doneAt: daysAgo(46) },
];

/**
 * The season so far, as the change log would have recorded it: schools added and applied to, an
 * admission with its award letter, to-dos checked off, scholarships won and started. The timeline
 * reads its journey from here.
 */
export const FIXTURE_HISTORY = () => {
  const h = FIXTURE_HOUSEHOLD.id;
  const rice = { schoolId: "fixture-school-1", schoolName: "Rice University" };
  const purdue = { schoolId: "fixture-school-2", schoolName: "Purdue University" };
  const baylor = { schoolId: "fixture-school-3", schoolName: "Baylor University" };
  const none = { schoolId: null, schoolName: "" };
  const rows = [
    { id: "fixture-log-1", ...rice, entity: "school" as const, entityId: rice.schoolId, summary: "Added to the list (Considering)", before: null, after: { name: rice.schoolName, status: "considering" }, userId: "fixture-student", createdAt: daysAgo(58) },
    { id: "fixture-log-2", ...purdue, entity: "school" as const, entityId: purdue.schoolId, summary: "Added to the list (Considering)", before: null, after: { name: purdue.schoolName, status: "considering" }, userId: "fixture-parent", createdAt: daysAgo(52) },
    { id: "fixture-log-3", ...rice, entity: "school" as const, entityId: rice.schoolId, summary: "Status Considering → Applying", before: { status: "considering" }, after: { status: "applying" }, userId: "fixture-student", createdAt: daysAgo(50) },
    { id: "fixture-log-4", ...none, entity: "task" as const, entityId: "fixture-task-5", summary: "Checked off: Ask two teachers for recommendation letters", before: { done: false }, after: { done: true }, userId: "fixture-student", createdAt: daysAgo(48) },
    { id: "fixture-log-5", ...purdue, entity: "school" as const, entityId: purdue.schoolId, summary: "Status Considering → Applying", before: { status: "considering" }, after: { status: "applying" }, userId: "fixture-student", createdAt: daysAgo(47) },
    { id: "fixture-log-6", ...rice, entity: "task" as const, entityId: "fixture-task-6", summary: "Checked off: Send SAT scores", before: { done: false }, after: { done: true }, userId: "fixture-student", createdAt: daysAgo(46) },
    { id: "fixture-log-7", ...none, entity: "scholarship" as const, entityId: "fixture-sch-6", summary: "Scholarship Example Credit Union Scholarship: Applying → Submitted", before: { status: "applying" }, after: { status: "submitted" }, userId: "fixture-parent", createdAt: daysAgo(45) },
    { id: "fixture-log-8", ...rice, entity: "school" as const, entityId: rice.schoolId, summary: "Status Applying → Applied", before: { status: "applying" }, after: { status: "applied" }, userId: "fixture-student", createdAt: daysAgo(44, 21) },
    { id: "fixture-log-9", ...purdue, entity: "school" as const, entityId: purdue.schoolId, summary: "Status Applying → Applied", before: { status: "applying" }, after: { status: "applied" }, userId: "fixture-student", createdAt: daysAgo(43, 22) },
    { id: "fixture-log-10", ...none, entity: "scholarship" as const, entityId: "fixture-sch-6", summary: "Scholarship won: Example Credit Union Scholarship, $1,000/yr for 1 yr", before: { status: "submitted" }, after: { status: "won", wonAnnualAmount: 1000, wonYears: 1 }, userId: "fixture-parent", createdAt: daysAgo(30) },
    { id: "fixture-log-11", ...baylor, entity: "school" as const, entityId: baylor.schoolId, summary: "Added to the list (Considering)", before: null, after: { name: baylor.schoolName, status: "considering" }, userId: "fixture-parent", createdAt: daysAgo(21) },
    { id: "fixture-log-12", ...none, entity: "scholarship" as const, entityId: "fixture-sch-5", summary: "Scholarship Example Robotics League Scholarship: Applying → Submitted", before: { status: "applying" }, after: { status: "submitted" }, userId: "fixture-student", createdAt: daysAgo(12) },
    { id: "fixture-log-13", ...rice, entity: "school" as const, entityId: rice.schoolId, summary: "Status Applied → Admitted", before: { status: "applied" }, after: { status: "admitted" }, userId: null, source: "email", createdAt: daysAgo(6, 17) },
    { id: "fixture-log-14", ...rice, entity: "award" as const, entityId: "fixture-award-1", summary: "Award added: Trustee Distinction Scholarship, $20,000/yr for 4 yr (merit)", before: null, after: { name: "Trustee Distinction Scholarship", kind: "merit", annualAmount: 20000, years: 4 }, userId: null, source: "email", createdAt: daysAgo(6, 17) },
    { id: "fixture-log-15", ...rice, entity: "award" as const, entityId: "fixture-award-2", summary: "Award added: Rice Investment grant, $12,500/yr for 4 yr (need)", before: null, after: { name: "Rice Investment grant", kind: "need", annualAmount: 12500, years: 4 }, userId: null, source: "email", createdAt: daysAgo(6, 17) },
    { id: "fixture-log-16", ...none, entity: "scholarship" as const, entityId: "fixture-sch-1", summary: "Scholarship Example Area Foundation Scholarship: Not tracked → Applying", before: { status: "new" }, after: { status: "applying" }, userId: "fixture-student", createdAt: daysAgo(3) },
  ];
  return rows.map((r) => ({ source: "manual", ...r, householdId: h }));
};

/**
 * Example outside scholarships (made-up names): mostly untracked, one being applied for (with its
 * "Apply" to-do and its application helper, below), one submitted, one won, one skipped, and one only for women so the gender
 * question has something to rule out.
 */
export const FIXTURE_SCHOLARSHIPS = () => {
  const base = { url: "https://example.test/scholarship", renewable: false, deadlineNote: "", requirements: [] as string[], meritBased: true, needBased: false, restrictions: [] as string[], fitReason: "", notes: "" };
  return [
    { ...base, id: "fixture-sch-1", name: "Example Area Foundation Scholarship", provider: "Example Area Foundation", amountText: "$1,000–$10,000", amountMin: 1000, amountMax: 10000, renewable: true, deadline: inDays(20), level: "county" as const, region: "Bexar County", eligibility: "Seniors at a Bexar County high school.", requirements: ["Essay", "Transcript", "One recommendation letter"], fields: ["Any"], status: "applying" as const, fit: "strong" as const, fitReason: "Bexar County senior with strong grades", taskId: "fixture-task-sch-1",
      // its date is last year's, and there are things only the family can settle
      dateStatus: "estimated" as const, dateSourceUrl: "https://example.test/scholarship/dates", dateCheckedAt: new Date("2026-12-28T12:00:00Z"), deadlineNote: "Usually closes around this date; this year's isn't posted yet.",
      vetting: [
        { id: "fixture-vet-1", text: "Ask the counselor to upload the transcript at least two weeks ahead.", who: "student" as const, done: false, doneBy: "", doneAt: null },
        { id: "fixture-vet-2", text: "The form asks for family financial information: decide what to share.", who: "parent" as const, done: false, doneBy: "", doneAt: null },
        { id: "fixture-vet-3", text: "Supply the first two pages of the latest Form 1040, with the numbers blacked out.", who: "parent" as const, auto: "doc:tax_return", done: false, doneBy: "", doneAt: null },
        { id: "fixture-vet-4", text: "Check the official page for this year's date, then lock it.", who: "either" as const, auto: "date", done: false, doneBy: "", doneAt: null },
      ] },
    { ...base, id: "fixture-sch-2", name: "Example Engineering Society Award", provider: "Example Society of Engineers, San Antonio", amountText: "$2,500", amountMin: 2500, amountMax: 2500, deadline: inDays(34), level: "local" as const, region: "San Antonio", eligibility: "Seniors planning to major in engineering.", requirements: ["Essay"], fields: ["Engineering"], status: "new" as const, fit: "strong" as const, fitReason: "Mechanical engineering major", taskId: null },
    { ...base, id: "fixture-sch-3", name: "Example Women in Engineering Scholarship", provider: "Example Women Engineers", amountText: "$5,000", amountMin: 5000, amountMax: 5000, deadline: inDays(50), level: "national" as const, region: "National", eligibility: "Women planning to study engineering.", fields: ["Engineering"], restrictions: ["Women only"], status: "new" as const, fit: "possible" as const, fitReason: "Engineering major; gender not on the profile", taskId: null },
    { ...base, id: "fixture-sch-4", name: "Example Texas Merit Award", provider: "Example Texas Fund", amountText: "$4,000/yr", amountMin: 4000, amountMax: 4000, renewable: true, deadline: inDays(75), level: "state" as const, region: "Texas", eligibility: "Texas seniors with a 3.5 GPA or higher.", fields: ["Any"], status: "new" as const, fit: "possible" as const, fitReason: "Texas resident; GPA not on the profile yet", taskId: null },
    { ...base, id: "fixture-sch-5", name: "Example Robotics League Scholarship", provider: "Example Robotics League", amountText: "$1,500", amountMin: 1500, amountMax: 1500, deadline: inDays(-6), level: "national" as const, region: "National", eligibility: "Seniors on a competition robotics team.", fields: ["STEM"], status: "submitted" as const, fit: "strong" as const, fitReason: "Robotics team member", taskId: null },
    { ...base, id: "fixture-sch-6", name: "Example Credit Union Scholarship", provider: "Example Credit Union", amountText: "$1,000", amountMin: 1000, amountMax: 1000, deadline: inDays(-40), level: "local" as const, region: "San Antonio", eligibility: "Members' children.", fields: ["Any"], status: "won" as const, fit: "strong" as const, fitReason: "Parent is a member", wonAnnualAmount: 1000, wonYears: 1, taskId: null },
    { ...base, id: "fixture-sch-7", name: "Example Need-Based Grant", provider: "Example Community Fund", amountText: "Up to $3,000", amountMin: null, amountMax: 3000, deadline: inDays(28), level: "local" as const, region: "San Antonio", eligibility: "Families under $60,000 a year.", meritBased: false, needBased: true, fields: ["Any"], status: "skipped" as const, fit: "unlikely" as const, fitReason: "Need-based; the family prefers merit", taskId: null },
  ];
};

/**
 * The application helper for the scholarship being applied for (made-up wording): a brief whose
 * rules ban AI-written essays, so the strongest notice shows, and two prompts. The first has
 * framing, the start of a draft, feedback and an example; the second is untouched.
 */
const HELPER_PROMPTS = [
  { id: "fixture-prompt-1", prompt: "Describe a time you led others through a setback. What did you do, and what did it change about how you lead?", wordLimit: 500, limitText: "500 words or fewer" },
  { id: "fixture-prompt-2", prompt: "How will you use your education to serve Bexar County?", wordLimit: 250, limitText: "250 words" },
];
export const FIXTURE_BRIEF: Brief = {
  verdict: "likely",
  verdictWhy: "A Bexar County senior headed to a four-year college: nothing rules Sam out. The 3.0 GPA rule can't be checked until the GPA is on the profile.",
  checks: [
    { requirement: "Graduating senior at a Bexar County high school", status: "met", why: "Class of 2027; the school's county isn't on the profile, so confirm it" },
    { requirement: "Cumulative GPA of 3.0 or higher", status: "unclear", why: "No GPA on the profile yet" },
    { requirement: "Enrolling full time at an accredited college in fall 2027", status: "met", why: "Three four-year colleges on the list" },
    { requirement: "Demonstrated financial need is considered", status: "ask_parent", why: "The form asks for family financial information" },
  ],
  rewards: [
    "Leadership shown through one sustained commitment, not a long list (40% of the score)",
    "Service that stays in Bexar County: past winners all named a local project",
    "A clear plan for the degree (20%)",
  ],
  donor: "The Example Area Foundation was started by local business owners to keep graduates working in the county. Its pages talk about neighbors investing in neighbors.",
  aiRule: "banned",
  aiRuleQuote: "Essays written in whole or in part with AI tools will not be considered.",
  aiRuleUrl: "https://example.test/scholarship/rules",
  prompts: HELPER_PROMPTS,
  essayNote: "These are last year's prompts; this year's application isn't open yet.",
  sources: [
    { title: "Scholarship page", url: "https://example.test/scholarship" },
    { title: "Rules and FAQ", url: "https://example.test/scholarship/rules" },
  ],
};
const FIXTURE_FRAMING: Framing = {
  reading: "They want one real setback and what you did while other people were counting on you. The second half matters most: how you lead differently now.",
  angles: [
    { title: "The season something broke", why: "A single sustained commitment is what this committee scores highest.", experiences: ["Your main activity, once it's on the profile"] },
    { title: "Leading without the title", why: "Shows leadership as something you did, not a position you held.", experiences: [] },
  ],
  structure: ["Open inside the setback: the moment it went wrong", "What others needed from you, and the choice you made", "What happened next, honestly, including what didn't work", "How you lead now, with one recent example", "One line that ties it to Bexar County"],
  questions: ["What exactly went wrong, and who was watching?", "What did you say to the group first?", "What do you do now that you didn't do before?"],
  avoid: ["Listing every activity", "A setback that was really someone else's fault", "Ending on a quote"],
};
const FIXTURE_FEEDBACK: Feedback = {
  overall: "A real start: the setback is specific. It stops before the part the prompt cares most about, which is what changed in how you lead.",
  promptFit: "It answers the first half. Nothing yet on what the setback changed.",
  working: ["The first sentence drops the reader into the moment"],
  fixes: [{ where: "We had three weeks left", issue: "This tells us the deadline but not what you did.", direction: "What was the first thing you asked the team to do, and why that?" }],
  at: "2026-12-27T18:00:00.000Z",
  words: 46,
};
export const FIXTURE_ESSAYS = [
  {
    ...HELPER_PROMPTS[0],
    id: "fixture-essay-1",
    draft: "We had three weeks left when the design we had spent all fall on stopped working. Everyone looked at me, and I did not have an answer. That night I wrote down what we still knew for sure and what we were only hoping was true. It was a short list.",
    draftSavedAt: new Date("2026-12-27T17:30:00Z"),
    framing: FIXTURE_FRAMING,
    feedback: FIXTURE_FEEDBACK,
    example: "The afternoon [the thing that failed, and how you found out], I was the one everybody turned to.\n\n[What you decided to do first, and why.] It was not a popular call. [Who pushed back, and what you said.]\n\nWhat I learned is that leading is mostly asking the next useful question. [One example from this year of you doing that.]\n\nI plan to study mechanical engineering and bring that habit home to Bexar County. [The local problem you want to work on.]",
  },
  { ...HELPER_PROMPTS[1], id: "fixture-essay-2", draft: "", draftSavedAt: null, framing: null, feedback: null, example: null },
].map((e) => ({ ...e, promptId: HELPER_PROMPTS.find((p) => p.prompt === e.prompt)!.id }));

/** Inserts the fixture family if it isn't there. Safe to call repeatedly. */
export async function seedFixtures(): Promise<void> {
  const db = await getDb();
  await db.insert(schema.households).values(FIXTURE_HOUSEHOLD).onConflictDoNothing();
  await db.insert(schema.accessCodes).values(FIXTURE_CODE).onConflictDoNothing();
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
        welcomedAt: u.joined ? new Date("2026-12-01T12:00:00Z") : null,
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
  const sch = FIXTURE_SCHOLARSHIPS();
  await db
    .insert(schema.tasks)
    .values(
      sch
        .filter((x) => x.taskId)
        .map((x) => ({ id: x.taskId!, householdId: FIXTURE_HOUSEHOLD.id, schoolId: null, title: `Apply: ${x.name}`, detail: `${x.provider} · ${x.amountText} · Needs: ${x.requirements.join(", ")}`, dueDate: x.deadline, category: "scholarship" as const, owner: "both" as const, url: x.url, source: "manual" as const, createdById: "fixture-student" })),
    )
    .onConflictDoNothing();
  await db
    .insert(schema.scholarships)
    .values(sch.map((x) => ({ ...x, householdId: FIXTURE_HOUSEHOLD.id })))
    .onConflictDoNothing();
  await db
    .insert(schema.scholarshipBriefs)
    .values({ scholarshipId: "fixture-sch-1", householdId: FIXTURE_HOUSEHOLD.id, data: FIXTURE_BRIEF, model: "fixture", researchedById: "fixture-student", researchedAt: new Date("2026-12-27T16:00:00Z") })
    .onConflictDoNothing();
  await db
    .insert(schema.scholarshipEssays)
    .values(FIXTURE_ESSAYS.map((e) => ({ ...e, scholarshipId: "fixture-sch-1", householdId: FIXTURE_HOUSEHOLD.id })))
    .onConflictDoNothing();
  await db.insert(schema.changeLog).values(FIXTURE_HISTORY()).onConflictDoNothing();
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
  // Special circumstances: the packet first (so the case, written a day later, isn't out of date), then the case and each school's forms.
  await db
    .insert(schema.appealPackets)
    .values({ householdId: FIXTURE_HOUSEHOLD.id, notes: FIXTURE_APPEAL_STORY, answers: FIXTURE_APPEAL_ANSWERS, interview: FIXTURE_APPEAL_INTERVIEW(), proposals: FIXTURE_APPEAL_PROPOSALS, proofStatus: { physician_letter: "requested" }, updatedById: "fixture-parent", updatedAt: daysAgo(3) })
    .onConflictDoNothing();
  await db.insert(schema.appealCases).values({ id: "fixture-case", householdId: FIXTURE_HOUSEHOLD.id, data: FIXTURE_APPEAL_CASE, source: "session", createdAt: daysAgo(2) }).onConflictDoNothing();
  await db.insert(schema.appealLetters).values({ id: "fixture-letter", householdId: FIXTURE_HOUSEHOLD.id, data: FIXTURE_APPEAL_LETTER, source: "session", createdAt: daysAgo(1) }).onConflictDoNothing();
  await db
    .insert(schema.aidStatus)
    .values([
      { schoolId: "fixture-school-1", householdId: FIXTURE_HOUSEHOLD.id, fafsaFiledOn: inDays(-30), cssFiledOn: inDays(-28), needOfferOn: inDays(-6), officeAnswers: { timing: "After the first offer, through the portal." } },
      { schoolId: "fixture-school-2", householdId: FIXTURE_HOUSEHOLD.id, fafsaFiledOn: inDays(-30) },
    ])
    .onConflictDoNothing();
}

/** Wipes ALL local data (every household, user, session, link) and reseeds. */
export async function resetToFixtures(): Promise<void> {
  const db = await getDb();
  await db.delete(schema.loginTokens);
  await db.delete(schema.accessCodes);
  await db.delete(schema.households); // cascades to users and sessions
  await seedFixtures();
}
