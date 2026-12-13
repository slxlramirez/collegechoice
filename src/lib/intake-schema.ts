import { z } from "zod";

// What reading one intake email may do. Deliberately small and additive: nothing here can delete
// anything, touch accounts or send mail. Every change is scoped to the sender's household when it
// is applied (src/lib/intake.ts), and every change is listed on the inbox item afterwards.
//
// A school is referred to either by its id (from the household's school list given to the reader)
// or, for a school the email introduces, by the `ref` of a create_school action in the same list.

const isoDate = z.string().describe("YYYY-MM-DD");
const SchoolRef = z.string().describe("An existing school's id, or the ref of a create_school action in this list");

export const IntakeActionSchema = z.discriminatedUnion("type", [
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

export const IntakeActionsSchema = z.object({
  summary: z.string().describe("One or two sentences: what this email is and what changed"),
  actions: z.array(IntakeActionSchema),
});

export type IntakeAction = z.infer<typeof IntakeActionSchema>;
export type IntakeActions = z.infer<typeof IntakeActionsSchema>;
