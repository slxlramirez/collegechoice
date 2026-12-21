import { z } from "zod";
import { ScholarshipFindingSchema } from "./scholarship-schema";

// What reading one intake email may do. Deliberately small: nothing here can touch accounts, family
// money settings or send mail. Most actions add; the correcting ones (update_award, remove_award,
// update_task, remove_task, set_cost) change or remove one thing, and the two removals are only
// carried out on the family's own word (applyIntake), never on a forwarded email alone. Every change is scoped to the sender's household when it
// is applied (src/lib/intake.ts), and every change is listed on the inbox item afterwards.
//
// A school is referred to either by its id (from the household's school list given to the reader)
// or, for a school the email introduces, by the `ref` of a create_school action in the same list.

const isoDate = z.string().describe("YYYY-MM-DD");
const SchoolRef = z.string().describe("An existing school's id, or the ref of a create_school action in this list");

// What the email reader (Claude Haiku, or a session) may return from the email itself.
export const ReaderActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("create_school"),
    ref: z.string().describe("Short handle other actions use to point at this new school, e.g. 'new1'"),
    name: z.string().describe("Official name, e.g. 'Baylor University'"),
    program: z.string().describe("Program or college if the email is about one, else ''"),
    status: z.enum(["considering", "applying", "applied", "admitted", "waitlisted", "denied", "committed"]),
  }),
  z.object({
    type: z.literal("set_status"),
    school: SchoolRef,
    status: z.enum(["considering", "applying", "applied", "admitted", "waitlisted", "denied", "committed"]),
    evidence: z.string().describe("The sentence in the email that shows this, quoted briefly"),
  }),
  z.object({
    type: z.literal("add_award"),
    school: SchoolRef,
    kind: z.enum(["merit", "need", "work_study", "loan"]),
    name: z.string(),
    annualAmount: z.number().describe("Dollars per year (divide a multi-year total by the years)"),
    years: z.number().describe("How many years it renews for; 4 if renewable and unstated, 1 if one-time"),
    notes: z.string().describe("Conditions, e.g. 'keep a 3.0 GPA', or ''"),
  }),
  z.object({
    type: z.literal("update_award"),
    awardId: z.string().describe("Id of an award from the school's awards list"),
    name: z.string().nullable().describe("New name, or null to leave it"),
    kind: z.enum(["merit", "need", "work_study", "loan"]).nullable().describe("New kind, or null to leave it"),
    annualAmount: z.number().nullable().describe("New dollars per year, or null to leave it"),
    years: z.number().nullable().describe("New number of years, or null to leave it"),
    notes: z.string().nullable().describe("Replacement notes, or null to leave them"),
    evidence: z.string().describe("The sentence that shows this, quoted briefly"),
  }),
  z.object({
    type: z.literal("remove_award"),
    awardId: z.string().describe("Id of an award from the school's awards list"),
    reason: z.string().describe("Why, in the family's words, e.g. 'Logan: that was entered twice'"),
  }),
  z.object({
    type: z.literal("set_cost"),
    school: SchoolRef,
    annualCost: z.number().describe("The whole yearly cost of attendance in dollars: billed charges (tuition, fees, housing, food) plus indirect costs (books, travel, personal) for one full year"),
    note: z.string().describe("Where it came from and what it covers, e.g. 'From the portal: $43,468 billed + $8,010 indirect, 2027-28'"),
  }),
  z.object({
    type: z.literal("update_task"),
    taskId: z.string().describe("Id of an open task from the household's task list"),
    title: z.string().nullable().describe("New title, or null to leave it"),
    dueDate: isoDate.nullable().describe("New due date, or null to leave it"),
    owner: z.enum(["student", "parent", "both"]).nullable().describe("New owner, or null to leave it"),
    evidence: z.string().describe("The sentence that shows this, quoted briefly"),
  }),
  z.object({
    type: z.literal("remove_task"),
    taskId: z.string().describe("Id of an open task from the household's task list"),
    reason: z.string().describe("Why, in the family's words"),
  }),
  z.object({
    type: z.literal("add_task"),
    school: SchoolRef.nullable().describe("null if not about one school"),
    title: z.string().describe("Short imperative, e.g. 'Submit the enrollment deposit'"),
    detail: z.string(),
    dueDate: isoDate.nullable(),
    owner: z.enum(["student", "parent", "both"]),
    category: z.enum(["application", "financial_aid", "scholarship", "testing", "visit", "housing", "enrollment", "other"]),
    url: z.string().nullable(),
  }),
  z.object({
    type: z.literal("complete_task"),
    taskId: z.string().describe("Id of an open task from the household's task list that this email shows is done"),
    evidence: z.string(),
  }),
  z.object({
    type: z.literal("add_contact"),
    school: SchoolRef,
    name: z.string().describe("The person's full name as signed, e.g. 'Lisa Norton'; or an office name if no person is named"),
    title: z.string().describe("Their title, e.g. 'Dean of Admissions', or ''"),
    role: z.enum(["admissions_counselor", "admissions", "financial_aid", "scholarships", "department", "honors", "housing", "billing", "leadership", "other"]),
    email: z.string().nullable().describe("Only if written in the email"),
    phone: z.string().nullable().describe("Only if written in the email"),
    contactFor: z.string().describe("Plain words: what to contact them about, e.g. 'Questions about the admission offer'"),
  }),
  z.object({
    type: z.literal("add_note"),
    school: SchoolRef,
    text: z.string().describe("A short note worth keeping on the school, in plain words"),
  }),
]);

const summary = z.string().describe("One or two sentences: what this email is and what changed");

/** What the email reader returns: it can't add scholarships, since it never opens a link. */
export const ReaderActionsSchema = z.object({ summary, actions: z.array(ReaderActionSchema) });

// Scholarship links the family typed (src/lib/scholarship-links.ts). These come from the link
// reader, which opened the page, or from a session; never from the email reader. A scholarship
// that isn't tied to one college goes on every family's list (facts only), like researched ones.
export const IntakeActionSchema = z.discriminatedUnion("type", [
  ...ReaderActionSchema.options,
  z.object({
    type: z.literal("add_scholarship"),
    link: z.string().describe("The link the family sent that this came from"),
    scholarship: ScholarshipFindingSchema,
  }),
  z.object({
    type: z.literal("skip_link"),
    link: z.string().describe("A link the family sent that nothing was added from"),
    reason: z.string().describe("One plain sentence: why it couldn't be figured out"),
  }),
]);

export const IntakeActionsSchema = z.object({ summary, actions: z.array(IntakeActionSchema) });

export type IntakeAction = z.infer<typeof IntakeActionSchema>;
export type IntakeActions = z.infer<typeof IntakeActionsSchema>;
