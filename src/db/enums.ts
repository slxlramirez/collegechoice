// Plain value lists shared by the database schema and browser code (no database imports here).

export const SCHOOL_STATUSES = ["considering", "applying", "applied", "admitted", "waitlisted", "denied", "committed"] as const;
export type SchoolStatus = (typeof SCHOOL_STATUSES)[number];

export const RESEARCH_STATUSES = ["pending", "running", "done", "failed", "no_key"] as const;

export const AWARD_KINDS = ["merit", "need", "work_study", "loan"] as const;
export type AwardKind = (typeof AWARD_KINDS)[number];

export const TASK_CATEGORIES = ["application", "financial_aid", "scholarship", "testing", "visit", "housing", "enrollment", "other"] as const;
export type TaskCategory = (typeof TASK_CATEGORIES)[number];

export const TASK_OWNERS = ["student", "parent", "both"] as const;
export type TaskOwner = (typeof TASK_OWNERS)[number];

export const TASK_SOURCES = ["research", "manual", "email"] as const;

export const INTAKE_SOURCES = ["email", "paste"] as const;
// pending: waiting to be read · applied: changes made · held: failed a safety check, not read ·
// ignored: someone dismissed it, or nothing in it to apply · failed: reading it errored
// duplicate: the same email/PDF was already received; it isn't read again
export const INTAKE_STATUSES = ["pending", "processing", "applied", "held", "ignored", "failed", "duplicate"] as const;
export type IntakeStatus = (typeof INTAKE_STATUSES)[number];

export const CHANGE_SOURCES = ["email", "paste", "manual", "review", "research", "chat"] as const;
export type ChangeSource = (typeof CHANGE_SOURCES)[number];

export const SCHOLARSHIP_STATUSES = ["new", "interested", "applying", "submitted", "won", "not_selected", "not_eligible", "skipped"] as const;
export type ScholarshipStatus = (typeof SCHOLARSHIP_STATUSES)[number];
export const SCHOLARSHIP_LEVELS = ["local", "county", "state", "national", "school"] as const;
export const FITS = ["strong", "possible", "unlikely", "unknown"] as const;
export type Fit = (typeof FITS)[number];
