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
