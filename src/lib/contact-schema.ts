import { z } from "zod";

// People and offices at a school: who's who and who to contact for what.
// "office" rows are generic (university level, from research); "person" rows are specific people
// (from research, from emails read by the intake, or added by hand).

export const CONTACT_ROLES = [
  "admissions_counselor", // the regional rep who reads applications from his area
  "admissions",
  "financial_aid",
  "scholarships",
  "department", // engineering college / department advising and recruitment
  "honors",
  "housing",
  "billing",
  "leadership", // deans and VPs who sign letters
  "other",
] as const;
export type ContactRole = (typeof CONTACT_ROLES)[number];

export const ContactFindingSchema = z.object({
  school: z.string().describe("Exactly as named in the app"),
  kind: z.enum(["person", "office"]),
  name: z.string().describe("Person's full name, or the office name"),
  title: z.string().describe("Job title, or '' for an office"),
  role: z.enum(CONTACT_ROLES),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  url: z.string().nullable().describe("Official page for this person or office"),
  contactFor: z.string().describe("Plain words: what to contact them about, e.g. 'Merit scholarship questions and appeals'"),
  notes: z.string().describe("Anything useful, e.g. 'Covers San Antonio / South Texas high schools'"),
});
export type ContactFinding = z.infer<typeof ContactFindingSchema>;
