import { z } from "zod";

// The student's profile, built in the onboarding walkthrough (/onboarding) and editable later.
// Everything is optional: the walkthrough saves as it goes and nothing blocks moving on.

const str = (max: number) => z.string().trim().max(max).optional();
const num = (min: number, max: number) => z.coerce.number().min(min).max(max).optional();

export const ACTIVITY_TYPES = ["STEM / robotics", "Sport", "Club", "Leadership", "Volunteer", "Job", "Arts / music", "Faith", "Scouting", "Other"] as const;
export const HONOR_LEVELS = ["School", "District / city", "Regional", "State", "National", "International"] as const;
export const PRIORITIES = [
  "Strong engineering program",
  "Low cost / big scholarships",
  "Close to home",
  "Far from home",
  "Small classes",
  "Big school energy",
  "Co-ops & internships",
  "Research",
  "Sports & school spirit",
  "Faith community",
  "Big city",
  "Small-town campus",
  "Good weather",
  "Friends going there",
] as const;

// Some scholarships are only for women (or men). "skip" = prefer not to say.
export const GENDERS = ["male", "female", "nonbinary", "skip"] as const;
export const GENDER_LABEL: Record<(typeof GENDERS)[number], string> = {
  male: "Male",
  female: "Female",
  nonbinary: "Nonbinary / another",
  skip: "Prefer not to say",
};

// Race and ethnicity, as the federal standard has asked it since 2024 (one question, pick all that
// apply). Many scholarships are for students of a given heritage; the free-text `heritage` holds the
// specifics (Mexican American, Vietnamese, a tribal nation).
export const ETHNICITIES = [
  "hispanic",
  "black",
  "asian",
  "native",
  "pacific",
  "mena",
  "white",
  "skip",
] as const;
export const ETHNICITY_LABEL: Record<(typeof ETHNICITIES)[number], string> = {
  hispanic: "Hispanic or Latino",
  black: "Black or African American",
  asian: "Asian",
  native: "American Indian or Alaska Native",
  pacific: "Native Hawaiian or Pacific Islander",
  mena: "Middle Eastern or North African",
  white: "White",
  skip: "Prefer not to say",
};

// Federal aid, state aid and many scholarships depend on it.
export const CITIZENSHIPS = ["citizen", "permanent_resident", "daca_undocumented", "international", "skip"] as const;
export const CITIZENSHIP_LABEL: Record<(typeof CITIZENSHIPS)[number], string> = {
  citizen: "U.S. citizen",
  permanent_resident: "Permanent resident (green card)",
  daca_undocumented: "DACA or undocumented",
  international: "International student (visa)",
  skip: "Prefer not to say",
};

// Odd, real scholarships exist for each of these.
export const QUIRKS = ["left_handed", "tall", "twin", "duck_calling"] as const;
export const QUIRK_LABEL: Record<(typeof QUIRKS)[number], string> = {
  left_handed: "Left-handed",
  tall: "Really tall",
  twin: "A twin or triplet",
  duck_calling: "Can call a duck",
};

export const ActivitySchema = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.enum(ACTIVITY_TYPES).catch("Other"),
  role: str(120),
  grades: str(40), // e.g. "9-12"
  hoursPerWeek: num(0, 80),
  impact: str(400), // one line: what you did / what happened
});

export const HonorSchema = z.object({
  name: z.string().trim().min(1).max(160),
  level: z.enum(HONOR_LEVELS).catch("School"),
  year: str(20),
});

export const StudentProfileSchema = z.object({
  // basics
  preferredName: str(60),
  highSchool: str(120),
  city: str(80),
  county: str(80),
  gradYear: num(2024, 2032),
  gender: z.enum(GENDERS).optional(),
  // numbers
  gpaUnweighted: num(0, 5),
  gpaWeighted: num(0, 7),
  classRank: str(40), // "12 of 540" or "top 5%"
  sat: num(400, 1600),
  act: num(1, 36),
  psat: num(320, 1520),
  nationalMerit: z.enum(["none", "commended", "semifinalist", "finalist", "unknown"]).optional(),
  apCourses: str(600),
  dualCredit: str(300),
  // what you do
  activities: z.array(ActivitySchema).max(20).optional(),
  honors: z.array(HonorSchema).max(25).optional(),
  // where you're headed
  majors: str(200),
  careerGoal: str(1000),
  whyMajor: str(1500),
  dream: str(1000),
  threeWords: str(120),
  somethingBuilt: str(1000),
  // what you want in a college
  priorities: z.array(z.enum(PRIORITIES)).max(PRIORITIES.length).optional(),
  // scholarship unlockers (all optional)
  firstGen: z.enum(["yes", "no", "skip"]).optional(),
  heritage: str(200),
  languages: str(200),
  faith: str(200),
  scouting: z.enum(["none", "Eagle Scout", "Girl Scout Gold Award", "Other scouting"]).optional(),
  militaryFamily: z.enum(["yes", "no", "skip"]).optional(),
  otherAffiliations: str(1000),
  ethnicity: z.array(z.enum(ETHNICITIES)).max(ETHNICITIES.length).optional(),
  citizenship: z.enum(CITIZENSHIPS).optional(),
  disability: z.enum(["yes", "no", "skip"]).optional(), // a disability, chronic illness or learning difference
  fosterCare: z.enum(["yes", "no", "skip"]).optional(), // in foster care now or before, or adopted from it
  quirks: z.array(z.enum(QUIRKS)).max(QUIRKS.length).optional(),
  // the student's federal loan (lib/loans.ts): off, the yearly federal max, or a set amount per year
  studentLoan: z.enum(["off", "max", "custom"]).optional(),
  studentLoanPerYear: num(0, 7500),
});

export type StudentProfileData = z.infer<typeof StudentProfileSchema>;
export type Activity = z.infer<typeof ActivitySchema>;
export type Honor = z.infer<typeof HonorSchema>;

// What Haiku's one read of the finished profile returns ("Coach's read").
export const CoachReadSchema = z.object({
  headline: z.string().describe("One upbeat sentence that captures who this student is, in plain words"),
  strengths: z.array(z.string()).describe("3-5 concrete strengths admissions and scholarship committees will notice"),
  storyThemes: z.array(z.string()).describe("2-3 themes that tie the profile together for essays and interviews"),
  scholarshipAngles: z.array(z.string()).describe("4-6 specific angles to search scholarships by (field, place, activity, affiliation), most promising first"),
  followUps: z.array(z.string()).describe("2-4 short questions whose answers would unlock more scholarships or a stronger application"),
});
export type CoachRead = z.infer<typeof CoachReadSchema>;

// Parent-only family profile (the parent's Profile page). Never shown to students, except one
// combined "family covers" yearly amount in their gap numbers when a parent ticks shareSupport.
export const AID_PREFERENCES = ["merit_first", "both", "need_first"] as const;
export const INCOME_BANDS = ["under_60k", "60_100k", "100_150k", "150_250k", "over_250k", "skip"] as const;
// The parents' first-sign-in quiz (/welcome, src/lib/parent-path.ts). It sets aidPreference (the
// lean: what the app shows first) and the parent's path on Home.
export const PAY_FEELINGS = ["calm", "fine", "worried", "avoiding"] as const;
export const TIGHTER = ["yes", "no", "complicated"] as const;
export const AID_CHOICES = [...AID_PREFERENCES, "unsure"] as const;
export const PARENT_GOALS = ["scholarships", "aid", "deadlines", "loans", "on_track", "real_cost"] as const;
export type ParentGoal = (typeof PARENT_GOALS)[number];
export const FamilyProfileSchema = z.object({
  aidPreference: z.enum(AID_PREFERENCES).optional(),
  aidChoice: z.enum(AID_CHOICES).optional(), // what they picked in the quiz; "unsure" = we suggested aidPreference
  payFeeling: z.enum(PAY_FEELINGS).optional(),
  tighter: z.enum(TIGHTER).optional(), // money tighter than the tax return shows (special circumstances)
  goals: z.array(z.enum(PARENT_GOALS)).max(PARENT_GOALS.length).optional(),
  incomeBand: z.enum(INCOME_BANDS).optional(),
  annualBudget: num(0, 200_000), // what the family plans to pay per year
  savings529: num(0, 5_000_000), // 529 balance today, $
  plan529Name: str(120), // e.g. "Texas College Savings Plan"
  use529PerYear: num(0, 500_000), // what to draw each year; blank = balance ÷ 4
  share529: z.boolean().optional(), // legacy: shared the 529 only (before shareSupport); still honored for the 529 part
  shareSupport: z.boolean().optional(), // include family support (529 + annualBudget + Parent PLUS) in the student's numbers
  parentPlus: z.boolean().optional(), // borrow Parent PLUS (lib/loans.ts); part of family support
  parentPlusPerYear: num(0, 20_000), // per year, capped by LOAN_RULES.parentPlus
  kidsInCollege: num(1, 10),
  parentsInHousehold: z.enum(["two", "one", "other"]).optional(),
  texasYears: num(0, 100), // years lived in Texas (Baumberger and in-state tuition ask)
  homeCounty: str(80),
  otherDependents: str(400), // e.g. a grandparent the family supports
  otherCollegeSavings: num(0, 5_000_000), // set aside for college outside the 529, $
  walkthroughDone: z.array(z.string().max(20)).max(10).optional(), // parent walkthrough steps finished
  parentEmployers: str(400),
  affiliations: str(1000), // military/veteran, union, church, clubs, alumni
  parentColleges: str(400), // colleges either parent graduated from: legacy awards (see lib/legacy.ts)
  parentScholarships: str(400), // scholarships the parents won themselves, e.g. a foundation's past scholar
  notes: str(2000),
});
export type FamilyProfileData = z.infer<typeof FamilyProfileSchema>;

/** What the 529 covers each year: the amount the parents set, or the balance spread over four years. */
export function perYear529(f: FamilyProfileData): number {
  if (f.use529PerYear != null) return Math.round(f.use529PerYear);
  return f.savings529 ? Math.round(f.savings529 / 4) : 0;
}
