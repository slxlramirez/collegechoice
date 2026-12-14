import Link from "next/link";
import type { Task } from "@/db/schema";
import type { SchoolBadge } from "@/lib/school-data";
import { DateTile, DueText } from "./brand";
import { SchoolMark } from "@/app/(app)/schools/tabs";
import { deleteTask, toggleTask } from "@/app/(app)/schools/actions";

export const OWNER_LABEL = { student: "Student", parent: "Parent", both: "Both" } as const;
export const CATEGORY_LABEL = {
  application: "Application",
  financial_aid: "Financial aid",
  scholarship: "Scholarship",
  testing: "Testing",
  visit: "Visit",
  housing: "Housing",
  enrollment: "Enrollment",
  other: "Other",
} as const;

/** One checklist row: the date tile, a bold title, who and what, and a big round check. */
export function TaskItem({ task, school }: { task: Task; school?: SchoolBadge | null }) {
  return (
    <li className={`flex items-start gap-4 py-4 ${task.done ? "opacity-70" : ""}`}>
      <DateTile date={task.dueDate} done={task.done} />
      <div className="min-w-0 flex-1">
        <p className={`text-[17px] font-semibold leading-snug ${task.done ? "text-muted line-through decoration-good/60" : ""}`}>
          {task.url ? (
            <a href={task.url} target="_blank" rel="noopener noreferrer" className="hover:text-brand">
              {task.title} <span className="text-sm font-normal text-muted">↗</span>
            </a>
          ) : (
            task.title
          )}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs">
          <DueText date={task.dueDate} done={task.done} className="text-sm" />
          <span className="rounded-full bg-paper px-2 py-0.5 font-medium text-muted">{OWNER_LABEL[task.owner]}</span>
          <span className="rounded-full bg-paper px-2 py-0.5 font-medium text-muted">{CATEGORY_LABEL[task.category]}</span>
          {school && (
            <Link href={`/schools/${school.id}`} className="inline-flex items-center gap-1.5 font-medium text-brand hover:underline">
              <SchoolMark id={school.id} name={school.name} image={school.image} size={18} />
              {school.name}
            </Link>
          )}
          {task.source === "manual" && (
            <form action={deleteTask} className="inline">
              <input type="hidden" name="taskId" value={task.id} />
              <button type="submit" className="text-muted hover:text-danger">
                Remove
              </button>
            </form>
          )}
        </div>
        {task.detail && <p className="mt-1.5 text-sm text-muted">{task.detail}</p>}
      </div>
      <form action={toggleTask} className="shrink-0">
        <input type="hidden" name="taskId" value={task.id} />
        <input type="hidden" name="done" value={task.done ? "false" : "true"} />
        <button
          type="submit"
          aria-label={task.done ? "Mark not done" : "Mark done"}
          title={task.done ? "Mark not done" : "Mark done"}
          className={`flex h-9 w-9 items-center justify-center rounded-full border-2 text-base font-bold transition ${
            task.done ? "border-good bg-good text-surface" : "border-line bg-surface text-transparent hover:border-good hover:text-good"
          }`}
        >
          ✓
        </button>
      </form>
    </li>
  );
}
