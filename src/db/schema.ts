import {
  pgTable,
  text,
  timestamp,
  pgEnum,
  index,
  integer,
  doublePrecision,
  jsonb,
  date,
  boolean,
  customType,
  primaryKey,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { SchoolProfile } from "@/lib/research-schema";
import type { IntakeActions } from "@/lib/intake-schema";
import type { CoachRead, FamilyProfileData, StudentProfileData } from "@/lib/profile-schema";
import type { AppealAnswers, AppealPlan, FactProposal } from "@/lib/appeal-schema";
import type { AppealCase, InterviewAnswer, ProofMark } from "@/lib/appeal-case-schema";
import type { AppealLetter, Sender } from "@/lib/appeal-letter-schema";
import type { PacketDoc } from "@/lib/packet-schema";
import type { Recommendations } from "@/lib/recommendations-schema";
import { DATE_STATUSES, type VetItem } from "@/lib/scholarship-check-schema";
import type { Brief, Feedback, Framing } from "@/lib/scholarship-helper-schema";
import {
  AWARD_KINDS,
  INTAKE_SOURCES,
  INTAKE_STATUSES,
  RESEARCH_STATUSES,
  SCHOOL_STATUSES,
  TASK_CATEGORIES,
  TASK_OWNERS,
  TASK_SOURCES,
  SCHOLARSHIP_STATUSES,
  SCHOLARSHIP_LEVELS,
  FITS,
} from "./enums";

export { AWARD_KINDS, RESEARCH_STATUSES, SCHOOL_STATUSES, TASK_CATEGORIES, TASK_OWNERS };
export type { AwardKind, IntakeStatus, SchoolStatus, TaskCategory, TaskOwner } from "./enums";

// Every family-owned row hangs off a household. Today there is one household
// (yours); keeping household_id on everything is what lets this become a
// multi-family app later without a rewrite.

export const roleEnum = pgEnum("role", ["parent", "student"]);

export const households = pgTable("households", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  // The invite code that started this family (src/lib/access-codes.ts); null for the first family.
  accessCode: text("access_code"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Invite codes that let a new family start its own workspace at /start (src/lib/access-codes.ts).
// Made with deploy/codes.sh. A code is an invitation to an empty workspace, not a key to anyone's
// data, so it's kept as typed (normalized: uppercase letters and digits) to be listed again.
export const accessCodes = pgTable("access_codes", {
  code: text("code").primaryKey(),
  note: text("note").notNull().default(""), // who it's for, e.g. "Maria's family"
  maxUses: integer("max_uses").notNull().default(1),
  uses: integer("uses").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    email: text("email").notNull().unique(),
    name: text("name").notNull().default(""),
    role: roleEnum("role").notNull(),
    invitedById: text("invited_by_id"),
    // Appearance (src/lib/appearance.ts): "neutral" | "kidney" | "stone", and "system" | "light" | "dark".
    theme: text("theme").notNull().default("neutral"),
    colorMode: text("color_mode").notNull().default("system"),
    // Email me when someone else in the family adds a scholarship to the board (src/lib/scholarship-notices.ts).
    notifyScholarships: boolean("notify_scholarships").notNull().default(true),
    // Email me a recap when the game plan changes, in a chat with the guide or by hand (src/lib/plan-recap.ts).
    notifyPlan: boolean("notify_plan").notNull().default(true),
    // Finished the first-sign-in welcome (/welcome). Until then every app page sends them there.
    welcomedAt: timestamp("welcomed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  },
  (t) => [index("users_household_idx").on(t.householdId)],
);

// One-time sign-in links. Only a SHA-256 hash of the token is stored.
export const loginTokens = pgTable(
  "login_tokens",
  {
    tokenHash: text("token_hash").primaryKey(),
    email: text("email").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    // A new family's first link (/start): the invite code and the role they picked. The family is
    // made only when the link is used, so a code can't make accounts for addresses nobody owns.
    signupCode: text("signup_code"),
    signupRole: roleEnum("signup_role"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("login_tokens_email_idx").on(t.email)],
);

// Server-side sessions. The cookie holds a random token; only its hash is stored.
export const sessions = pgTable(
  "sessions",
  {
    idHash: text("id_hash").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

// Schools the family is considering. Student and parents both add and edit them.
export const schoolStatusEnum = pgEnum("school_status", SCHOOL_STATUSES);

// Background research: Wikidata facts + logo first, then Claude web research (needs ANTHROPIC_API_KEY).
export const researchStatusEnum = pgEnum("research_status", RESEARCH_STATUSES);

export const schools = pgTable(
  "schools",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // e.g. "College of Engineering" when the family is looking at one program
    program: text("program").notNull().default(""),
    city: text("city").notNull().default(""),
    state: text("state").notNull().default(""),
    website: text("website").notNull().default(""),
    status: schoolStatusEnum("status").notNull().default("considering"),
    notes: text("notes").notNull().default(""),
    addedById: text("added_by_id").references(() => users.id, { onDelete: "set null" }),
    updatedById: text("updated_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    // Filled in by background research (src/lib/enrich.ts)
    wikidataId: text("wikidata_id"),
    ipedsId: text("ipeds_id"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    profile: jsonb("profile").$type<SchoolProfile>(),
    researchStatus: researchStatusEnum("research_status"),
    researchStartedAt: timestamp("research_started_at", { withTimezone: true }),
    researchedAt: timestamp("researched_at", { withTimezone: true }),
    researchError: text("research_error"),
  },
  (t) => [index("schools_household_idx").on(t.householdId)],
);

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

// A school's logo (wide, from Wikidata) and icon (square, from its website), stored in the
// database so pages only ever load images from this site.
export const schoolImages = pgTable(
  "school_images",
  {
    schoolId: text("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["logo", "icon"] }).notNull(),
    contentType: text("content_type").notNull(),
    data: bytea("data").notNull(),
    sourceUrl: text("source_url").notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.schoolId, t.kind] })],
);

// Aid a school has offered (from award letters). Amounts are dollars per year.
export const awardKindEnum = pgEnum("award_kind", AWARD_KINDS);

export const awards = pgTable(
  "awards",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    schoolId: text("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    kind: awardKindEnum("kind").notNull(),
    name: text("name").notNull(),
    annualAmount: integer("annual_amount").notNull(),
    years: integer("years").notNull().default(4),
    notes: text("notes").notNull().default(""),
    addedById: text("added_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("awards_school_idx").on(t.schoolId)],
);

// The game plan: deadlines and to-dos. Research adds them per school; anyone can add their own.
export const taskCategoryEnum = pgEnum("task_category", TASK_CATEGORIES);
export const taskOwnerEnum = pgEnum("task_owner", TASK_OWNERS);
export const taskSourceEnum = pgEnum("task_source", TASK_SOURCES);

export const tasks = pgTable(
  "tasks",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    schoolId: text("school_id").references(() => schools.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    detail: text("detail").notNull().default(""),
    dueDate: date("due_date", { mode: "string" }),
    // When to begin so the due date is met without a scramble. null = use the step's usual prep time.
    startDate: date("start_date", { mode: "string" }),
    // The due date is the school's own deadline (miss it and something is lost), not the family's target.
    firm: boolean("firm").notNull().default(false),
    category: taskCategoryEnum("category").notNull().default("other"),
    owner: taskOwnerEnum("owner").notNull().default("both"),
    url: text("url").notNull().default(""),
    source: taskSourceEnum("source").notNull().default("manual"),
    // The standard game-plan step this to-do is for (src/lib/game-plan-catalog.ts), e.g. "fafsa".
    // "" when nobody has said; milestoneOf() then reads it from the title.
    milestone: text("milestone").notNull().default(""),
    done: boolean("done").notNull().default(false),
    doneById: text("done_by_id").references(() => users.id, { onDelete: "set null" }),
    doneAt: timestamp("done_at", { withTimezone: true }),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("tasks_household_idx").on(t.householdId), index("tasks_school_idx").on(t.schoolId)],
);

// What a school's game plan holds besides its to-dos (src/lib/game-plan.ts): where the student ranks
// it and why, standard steps that don't apply there, and notes. The steps themselves are `tasks`.
export type PlanNote = { id: string; text: string; userId: string; by: string; at: string };
// News the family is waiting on from a school: when it's expected (one day, or a window), how sure
// that is, and the day it came. Nothing to do but watch for it, so it isn't a to-do.
export type PlanExpect = {
  id: string;
  kind: "aid_offer" | "merit" | "scholarship" | "housing" | "other";
  title: string;
  from: string | null; // earliest day it could come (YYYY-MM-DD)
  to: string | null; // latest; null when it's one day
  basis: "confirmed" | "estimated"; // the school said so, or it's last year's pattern
  note: string;
  url: string;
  heardOn: string | null;
};
export const schoolPlans = pgTable(
  "school_plans",
  {
    schoolId: text("school_id")
      .primaryKey()
      .references(() => schools.id, { onDelete: "cascade" }),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    rank: integer("rank"), // 1 = most wanted; null = not ranked yet
    why: text("why").notNull().default(""), // the reason for its place, in the student's words
    skipped: jsonb("skipped").$type<string[]>().notNull().default([]), // step keys marked "not needed here"
    notes: jsonb("notes").$type<PlanNote[]>().notNull().default([]), // the whole family sees these
    expects: jsonb("expects").$type<PlanExpect[]>().notNull().default([]), // what we're waiting to hear, and when
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("school_plans_household_idx").on(t.householdId)],
);

// Conversations with the plan guide (src/lib/plan-chat.ts), kept word for word. Parents can read the
// student's and each other's; the student can read only their own.
export const planChats = pgTable(
  "plan_chats",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }), // they pressed "Finish"
  },
  (t) => [index("plan_chats_household_idx").on(t.householdId, t.lastMessageAt)],
);

export const planMessages = pgTable(
  "plan_messages",
  {
    id: text("id").primaryKey(),
    chatId: text("chat_id")
      .notNull()
      .references(() => planChats.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["user", "assistant"] }).notNull(),
    text: text("text").notNull(),
    changes: jsonb("changes").$type<string[]>().notNull().default([]), // what this reply changed in the plan
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("plan_messages_chat_idx").on(t.chatId, t.createdAt)],
);

// Every change to the game plan that the family hasn't been emailed about yet, and those it has
// (recap_at set). The change log keeps the permanent history; this is the recap's queue.
export const planChanges = pgTable(
  "plan_changes",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    chatId: text("chat_id").references(() => planChats.id, { onDelete: "set null" }), // null = made by hand
    schoolName: text("school_name").notNull().default(""),
    kind: text("kind", { enum: ["check", "step", "todo", "rank", "status", "note", "expect"] }).notNull(),
    entityId: text("entity_id").notNull(),
    summary: text("summary").notNull(),
    recapAt: timestamp("recap_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("plan_changes_pending_idx").on(t.recapAt, t.createdAt)],
);

// Reminder emails already sent (src/lib/reminders.ts): one row per to-do, due date, step and
// person, so a step goes out once even across restarts. A new due date starts a fresh ladder.
export const taskReminders = pgTable(
  "task_reminders",
  {
    taskId: text("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    step: text("step").notNull(), // ReminderStep: "begin" | "d14" | "d7" | "d3" | "d1" | "d0" | "late1" | "late7"
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.taskId, t.dueDate, t.step, t.userId] })],
);

// Email intake: forwarded or pasted emails (award letters, admission decisions, portal notices)
// that get read and turned into updates on the family's schools. See src/lib/intake.ts.
export const intakeSourceEnum = pgEnum("intake_source", INTAKE_SOURCES);
export const intakeStatusEnum = pgEnum("intake_status", INTAKE_STATUSES);

export const intakeItems = pgTable(
  "intake_items",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }), // who sent or pasted it
    source: intakeSourceEnum("source").notNull(),
    fromAddress: text("from_address").notNull().default(""),
    subject: text("subject").notNull().default(""),
    body: text("body").notNull().default(""),
    note: text("note").notNull().default(""), // what the family member added when pasting
    messageId: text("message_id").notNull().default(""), // the email's Message-ID, so the "what was done" reply threads under it
    status: intakeStatusEnum("status").notNull().default("pending"),
    reason: text("reason").notNull().default(""), // why it was held / ignored / failed
    notices: jsonb("notices").$type<string[]>().notNull().default([]), // e.g. an attachment that was skipped
    fingerprint: text("fingerprint").notNull().default(""), // hash of the text + attachments, to catch the same email twice
    authCheck: text("auth_check").notNull().default(""), // SPF/DKIM summary for emails
    summary: text("summary").notNull().default(""),
    actions: jsonb("actions").$type<IntakeActions>(),
    applied: jsonb("applied").$type<string[]>(), // human-readable list of what changed
    processedBy: text("processed_by").notNull().default(""), // "ai" | "session"
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (t) => [index("intake_household_idx").on(t.householdId, t.receivedAt), index("intake_fingerprint_idx").on(t.householdId, t.fingerprint)],
);

export const intakeAttachments = pgTable(
  "intake_attachments",
  {
    id: text("id").primaryKey(),
    itemId: text("item_id")
      .notNull()
      .references(() => intakeItems.id, { onDelete: "cascade" }),
    filename: text("filename").notNull(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    data: bytea("data").notNull(),
  },
  (t) => [index("intake_attachments_item_idx").on(t.itemId)],
);

// What the intake reader has been taught: corrections from the family on an inbox item, or rules
// added after reviewing its readings in a session. Added to its instructions on every read.
export const intakeLessons = pgTable(
  "intake_lessons",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id").references(() => households.id, { onDelete: "cascade" }), // null = applies to every family
    itemId: text("item_id").references(() => intakeItems.id, { onDelete: "set null" }),
    text: text("text").notNull(),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    source: text("source", { enum: ["family", "review"] }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("intake_lessons_household_idx").on(t.householdId)],
);

// History: every change to a school, its aid and its to-dos, by whom, from where, before and after.
// Rows are never edited or deleted (except with the whole household), and have no foreign key to
// schools/awards so history outlives a deleted school or award.
export const changeLog = pgTable(
  "change_log",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    schoolId: text("school_id"),
    schoolName: text("school_name").notNull().default(""),
    entity: text("entity", { enum: ["school", "award", "task", "scholarship", "profile", "contact", "plan"] }).notNull(),
    entityId: text("entity_id").notNull(),
    summary: text("summary").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    source: text("source").notNull(), // ChangeSource
    itemId: text("item_id"), // the intake item it came from, if any
    userId: text("user_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("change_log_school_idx").on(t.schoolId, t.createdAt), index("change_log_household_idx").on(t.householdId, t.createdAt)],
);

// The student's own profile (onboarding walkthrough), plus Haiku's one read of it.
export const studentProfiles = pgTable("student_profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  householdId: text("household_id")
    .notNull()
    .references(() => households.id, { onDelete: "cascade" }),
  data: jsonb("data").$type<StudentProfileData>().notNull().default({}),
  stepsDone: jsonb("steps_done").$type<string[]>().notNull().default([]),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  coachRead: jsonb("coach_read").$type<CoachRead>(),
  coachReadAt: timestamp("coach_read_at", { withTimezone: true }),
  coachReads: integer("coach_reads").notNull().default(0), // AI reads used (cost cap)
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Parent-only: what the family can pay, aid preference, affiliations that unlock scholarships.
export const familyProfiles = pgTable("family_profiles", {
  householdId: text("household_id")
    .primaryKey()
    .references(() => households.id, { onDelete: "cascade" }),
  data: jsonb("data").$type<FamilyProfileData>().notNull().default({}),
  updatedById: text("updated_by_id").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// Outside scholarships found by research, tracked from "new" to "won".
export const scholarshipStatusEnum = pgEnum("scholarship_status", SCHOLARSHIP_STATUSES);
export const scholarshipLevelEnum = pgEnum("scholarship_level", SCHOLARSHIP_LEVELS);
export const fitEnum = pgEnum("fit", FITS);

export const scholarships = pgTable(
  "scholarships",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    provider: text("provider").notNull().default(""),
    url: text("url").notNull().default(""),
    amountText: text("amount_text").notNull().default(""),
    amountMin: integer("amount_min"),
    amountMax: integer("amount_max"),
    renewable: boolean("renewable"),
    deadline: date("deadline", { mode: "string" }),
    deadlineNote: text("deadline_note").notNull().default(""),
    level: scholarshipLevelEnum("level").notNull().default("national"),
    region: text("region").notNull().default(""),
    eligibility: text("eligibility").notNull().default(""),
    requirements: jsonb("requirements").$type<string[]>().notNull().default([]),
    meritBased: boolean("merit_based").notNull().default(true),
    needBased: boolean("need_based").notNull().default(false),
    fields: jsonb("fields").$type<string[]>().notNull().default([]),
    restrictions: jsonb("restrictions").$type<string[]>().notNull().default([]),
    status: scholarshipStatusEnum("status").notNull().default("new"),
    fit: fitEnum("fit").notNull().default("unknown"),
    fitReason: text("fit_reason").notNull().default(""),
    wonAnnualAmount: integer("won_annual_amount"), // per year, once won: closes the gap at every school
    wonYears: integer("won_years"),
    notes: text("notes").notNull().default(""),
    // How far to trust the deadline, where it was read, and what the family should check before
    // applying (src/lib/scholarship-check-schema.ts). Research reloads leave these alone.
    dateStatus: text("date_status", { enum: DATE_STATUSES }).notNull().default("unchecked"),
    dateSourceUrl: text("date_source_url").notNull().default(""),
    dateCheckedAt: timestamp("date_checked_at", { withTimezone: true }),
    vetting: jsonb("vetting").$type<VetItem[]>().notNull().default([]),
    taskId: text("task_id"), // the game-plan to-do created when someone starts applying
    // Who put it on the board and when; the family's email about it goes out once tracked_notice_at
    // is set (src/lib/scholarship-notices.ts). Cleared again when it comes off the board.
    trackedById: text("tracked_by_id"),
    trackedAt: timestamp("tracked_at", { withTimezone: true }),
    trackedNoticeAt: timestamp("tracked_notice_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("scholarships_household_idx").on(t.householdId)],
);

// The application helper (src/lib/scholarship-helper.ts): what the official page says about one
// tracked scholarship, read against the student's profile. One per scholarship; researching again
// replaces it.
export const scholarshipBriefs = pgTable("scholarship_briefs", {
  scholarshipId: text("scholarship_id")
    .primaryKey()
    .references(() => scholarships.id, { onDelete: "cascade" }),
  householdId: text("household_id")
    .notNull()
    .references(() => households.id, { onDelete: "cascade" }),
  data: jsonb("data").$type<Brief>().notNull(),
  model: text("model").notNull().default(""),
  researchedById: text("researched_by_id").references(() => users.id, { onDelete: "set null" }),
  researchedAt: timestamp("researched_at", { withTimezone: true }).notNull().defaultNow(),
});

// One essay prompt's workspace. `draft` is the student's own writing: only the student's typing
// ever goes into it, and parents can read it. Framing, feedback and the example are the app's
// help, kept apart from it. The example is educational only and is never the thing to submit.
export const scholarshipEssays = pgTable(
  "scholarship_essays",
  {
    id: text("id").primaryKey(),
    scholarshipId: text("scholarship_id")
      .notNull()
      .references(() => scholarships.id, { onDelete: "cascade" }),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    promptId: text("prompt_id").notNull(), // from the prompt's words, so a draft survives new research
    prompt: text("prompt").notNull(),
    wordLimit: integer("word_limit"),
    limitText: text("limit_text").notNull().default(""),
    custom: boolean("custom").notNull().default(false), // typed in by the family
    draft: text("draft").notNull().default(""),
    draftSavedAt: timestamp("draft_saved_at", { withTimezone: true }),
    framing: jsonb("framing").$type<Framing>(),
    example: text("example"),
    feedback: jsonb("feedback").$type<Feedback>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("scholarship_essays_prompt_idx").on(t.scholarshipId, t.promptId), index("scholarship_essays_household_idx").on(t.householdId)],
);

// Special circumstances packet (parents only): what the family wants financial aid offices to
// reconsider. Notes plus files (letter, doctor's letter, income history…), read into an
// AppealPlan (src/lib/appeal-schema.ts). Never shown to students; nothing here goes in the
// change log or the timeline.
export const appealPackets = pgTable("appeal_packets", {
  householdId: text("household_id")
    .primaryKey()
    .references(() => households.id, { onDelete: "cascade" }),
  notes: text("notes").notNull().default(""),
  answers: jsonb("answers").$type<AppealAnswers>().notNull().default({}), // the story, from the parent walkthrough
  proposals: jsonb("proposals").$type<FactProposal[]>().notNull().default([]), // facts found in the documents, for the family to accept
  requestedAt: timestamp("requested_at", { withTimezone: true }), // a parent asked for a (new) analysis
  interview: jsonb("interview").$type<InterviewAnswer[]>().notNull().default([]), // answers to the case's questions
  proofStatus: jsonb("proof_status").$type<Record<string, ProofMark>>().notNull().default({}), // checklist items settled without a file
  caseRequestedAt: timestamp("case_requested_at", { withTimezone: true }), // a parent asked for the case to be (re)built
  letterRequestedAt: timestamp("letter_requested_at", { withTimezone: true }), // a parent asked for the letter to be (re)drafted
  sender: jsonb("sender").$type<Sender>().notNull().default({}), // who signs the letter and how the office reaches them
  updatedById: text("updated_by_id").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// The family's financial documents. Read and write the bytes only through src/lib/file-vault.ts:
// they're encrypted with a key that isn't in the database, and packet-only files must never reach
// a reader (the AI or a review session).
export const appealFiles = pgTable(
  "appeal_files",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    filename: text("filename").notNull(),
    contentType: text("content_type").notNull(),
    docType: text("doc_type").notNull().default("other"), // DOC_TYPES in src/lib/appeal-schema.ts
    size: integer("size").notNull(),
    data: bytea("data").notNull(),
    title: text("title").notNull().default(""), // how a letter's enclosure list names it; blank = the document type
    pages: integer("pages"), // PDFs and images we could open
    sealed: boolean("sealed").notNull().default(false), // `data` is encrypted (false: uploaded before encryption, until the next start)
    packetOnly: boolean("packet_only").notNull().default(false), // goes in packets only: never read to build the case
    numbersCovered: boolean("numbers_covered").notNull().default(false), // a parent checked that SSNs and account numbers are blacked out
    // a parent lets the student download it for scholarship applications (the only way a student ever gets one)
    sharedWithStudent: boolean("shared_with_student").notNull().default(false),
    expiresOn: date("expires_on", { mode: "string" }), // deleted by itself on this day; null = kept
    expiryNoticeAt: timestamp("expiry_notice_at", { withTimezone: true }), // when the parents were emailed that it's about to go
    uploadedById: text("uploaded_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("appeal_files_household_idx").on(t.householdId)],
);

// Who opened, downloaded or deleted a document, shown to the parents on /aid/special-circumstances/packets. Keeps the
// document's name, not a reference, so the line outlives the file.
export const fileEvents = pgTable(
  "file_events",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    what: text("what").notNull(), // the document's name
    action: text("action", { enum: ["added", "opened", "packet", "read", "removed", "expired"] }).notNull(),
    detail: text("detail").notNull().default(""), // which packet it went into, or who read it
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("file_events_household_idx").on(t.householdId, t.at)],
);

// The letters every packet starts from: one for schools, one for scholarships. A packet follows its
// shared letter until a parent changes the packet's own copy. Parents only.
export const sharedLetters = pgTable(
  "shared_letters",
  {
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["school", "scholarship"] }).notNull(),
    subject: text("subject").notNull().default(""),
    body: text("body").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.householdId, t.kind] })],
);

// One packet for one school, scholarship or other reader: its letter, the documents picked for it
// and when it went out. The PDF is built when it's downloaded and never stored. Parents only.
export const aidPackets = pgTable(
  "aid_packets",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["school", "scholarship", "other"] }).notNull(),
    schoolId: text("school_id").references(() => schools.id, { onDelete: "cascade" }),
    scholarshipId: text("scholarship_id").references(() => scholarships.id, { onDelete: "cascade" }),
    name: text("name").notNull().default(""), // who it's for, when it's neither
    voice: text("voice", { enum: ["parents", "student"] }).notNull().default("parents"),
    withLetter: boolean("with_letter").notNull().default(true),
    greeting: text("greeting").notNull().default(""), // blank = the usual one for its kind
    subject: text("subject"), // null = follows the shared letter
    body: text("body"), // null = follows the shared letter
    documents: jsonb("documents").$type<PacketDoc[]>().notNull().default([]), // in the order they go in
    charLimit: integer("char_limit"),
    pageLimit: integer("page_limit"),
    notes: text("notes").notNull().default(""), // how this one wants it sent; never printed
    sentOn: date("sent_on", { mode: "string" }),
    updatedById: text("updated_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("aid_packets_household_idx").on(t.householdId),
    uniqueIndex("aid_packets_school_idx").on(t.householdId, t.schoolId),
    uniqueIndex("aid_packets_scholarship_idx").on(t.householdId, t.scholarshipId),
  ],
);

export const appealPlans = pgTable(
  "appeal_plans",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    data: jsonb("data").$type<AppealPlan>().notNull(),
    source: text("source", { enum: ["session", "ai"] }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("appeal_plans_household_idx").on(t.householdId, t.createdAt)],
);

// The case built from the packet (src/lib/appeal-case-schema.ts): the argument, what to keep and
// cut, claims, requests, proof, conflicts and open questions. A new row per read; the latest wins.
// Parents only, like the rest of the packet.
export const appealCases = pgTable(
  "appeal_cases",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    data: jsonb("data").$type<AppealCase>().notNull(),
    source: text("source", { enum: ["session", "ai"] }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("appeal_cases_household_idx").on(t.householdId, t.createdAt)],
);

// The letter drafted from the case (src/lib/appeal-letter-schema.ts): one shared body plus a
// paragraph per request, so each school gets only the requests its forms can act on. A new row per
// draft; the latest wins, and a parent's edits change that row. Parents only.
export const appealLetters = pgTable(
  "appeal_letters",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    data: jsonb("data").$type<AppealLetter>().notNull(),
    source: text("source", { enum: ["session", "ai"] }).notNull(),
    editedAt: timestamp("edited_at", { withTimezone: true }), // a parent changed the wording
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("appeal_letters_household_idx").on(t.householdId, t.createdAt)],
);

// Where each school's financial aid stands (/aid): which forms are in, whether a need-based offer
// has come, where the special-circumstances request is, and what the aid office said when asked.
// Parents only; not in the change log.
export const aidStatus = pgTable("aid_status", {
  schoolId: text("school_id")
    .primaryKey()
    .references(() => schools.id, { onDelete: "cascade" }),
  householdId: text("household_id")
    .notNull()
    .references(() => households.id, { onDelete: "cascade" }),
  fafsaFiledOn: date("fafsa_filed_on", { mode: "string" }),
  cssFiledOn: date("css_filed_on", { mode: "string" }),
  needOfferOn: date("need_offer_on", { mode: "string" }), // the school has calculated need: only then is there something to appeal
  appealStatus: text("appeal_status", { enum: ["not_started", "sent", "decided"] }).notNull().default("not_started"),
  appealSentOn: date("appeal_sent_on", { mode: "string" }),
  studentId: text("student_id").notNull().default(""), // the school's ID for the student, for the letter's reference line
  officeAnswers: jsonb("office_answers").$type<Record<string, string>>().notNull().default({}), // what the aid office said, by question key
  updatedById: text("updated_by_id").references(() => users.id, { onDelete: "set null" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// The latest aid outlook and recommendations for a household (written after a review).
export const recommendations = pgTable("recommendations", {
  id: text("id").primaryKey(),
  householdId: text("household_id")
    .notNull()
    .references(() => households.id, { onDelete: "cascade" }),
  data: jsonb("data").$type<Recommendations>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// People and offices at each school: who's who and who to contact for what.
export const contacts = pgTable(
  "contacts",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    schoolId: text("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["person", "office"] }).notNull(),
    name: text("name").notNull(),
    title: text("title").notNull().default(""),
    role: text("role").notNull().default("other"), // ContactRole
    email: text("email").notNull().default(""),
    phone: text("phone").notNull().default(""),
    url: text("url").notNull().default(""),
    contactFor: text("contact_for").notNull().default(""),
    notes: text("notes").notNull().default(""),
    source: text("source", { enum: ["research", "email", "manual"] }).notNull(),
    itemId: text("item_id"), // the intake email it was learned from
    lastHeardAt: timestamp("last_heard_at", { withTimezone: true }), // when they last emailed us
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("contacts_school_idx").on(t.schoolId)],
);

// "If you do nothing else today, do this": one pick per person per day, kept so it stays put
// all day and so finishing it builds a streak.
export const dailyFocus = pgTable(
  "daily_focus",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    key: text("key").notNull(), // e.g. "task:<id>", "scholarship:<id>", "profile"
    title: text("title").notNull(),
    why: text("why").notNull(),
    href: text("href").notNull(),
    doneAt: timestamp("done_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

export type User = typeof users.$inferSelect;
export type School = typeof schools.$inferSelect;
export type Award = typeof awards.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type SchoolPlanRow = typeof schoolPlans.$inferSelect;
export type PlanChat = typeof planChats.$inferSelect;
export type PlanMessage = typeof planMessages.$inferSelect;
export type PlanChange = typeof planChanges.$inferSelect;
export type Household = typeof households.$inferSelect;
export type IntakeItem = typeof intakeItems.$inferSelect;
export type Scholarship = typeof scholarships.$inferSelect;
export type ScholarshipEssay = typeof scholarshipEssays.$inferSelect;
export type Contact = typeof contacts.$inferSelect;
export type Role = (typeof roleEnum.enumValues)[number];

// Typical pay for graduates of one program at one school, for the Payback forecast. Public data
// (College Scorecard field-of-study earnings), picked to match the student's major and loaded
// with scripts/earnings-to-sql.ts.
export const programEarnings = pgTable(
  "program_earnings",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    schoolId: text("school_id")
      .notNull()
      .references(() => schools.id, { onDelete: "cascade" }),
    field: text("field").notNull(), // e.g. "Mechanical Engineering"
    credential: text("credential").notNull().default("Bachelor's"),
    medianEarnings: integer("median_earnings").notNull(), // $/yr
    yearsAfter: integer("years_after").notNull(), // years after finishing the program
    source: text("source").notNull().default(""),
    url: text("url").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("program_earnings_school_field_idx").on(t.schoolId, t.field, t.credential)],
);

// Every AI answer someone asked for: who, which feature, the model, tokens and estimated cost,
// what was sent and what came back. It enforces the weekly limit per person now and can carry a
// credit balance (paid answers) later.
export const aiRequests = pgTable(
  "ai_requests",
  {
    id: text("id").primaryKey(),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    feature: text("feature").notNull(), // e.g. "what_if"
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    costMicros: integer("cost_micros").notNull().default(0), // estimated, millionths of a dollar
    input: jsonb("input").notNull(),
    output: jsonb("output"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("ai_requests_user_idx").on(t.userId, t.feature, t.createdAt)],
);

// Proof that someone agreed to the Terms and Privacy Policy: which versions, when, and from
// where. A new row each time the documents change and they agree again (lib/agreements.ts).
export const agreements = pgTable(
  "agreements",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    termsVersion: text("terms_version").notNull(),
    privacyVersion: text("privacy_version").notNull(),
    statement: text("statement").notNull(), // the exact words they agreed to
    ip: text("ip").notNull().default(""),
    userAgent: text("user_agent").notNull().default(""),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("agreements_user_idx").on(t.userId, t.acceptedAt)],
);

// Named slider settings on Outlook ("Load model: More cash"), up to three per person
// (outlook/model-actions.ts). Data is ModelInputs (lib/gap-model.ts).
export const savedModels = pgTable(
  "saved_models",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    householdId: text("household_id")
      .notNull()
      .references(() => households.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    data: jsonb("data").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("saved_models_user_idx").on(t.userId)],
);
