import Link from "next/link";
import type { Task } from "@/db/schema";
import { daysFromToday, shortDate } from "@/lib/format";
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

function Due({ date, done }: { date: string | null; done: boolean }) {
  if (!date) return <span className="text-muted">No date</span>;
  const d = daysFromToday(date);
  const tone = done ? "text-muted" : d < 0 ? "text-danger font-semibold" : d <= 14 ? "text-accent font-semibold" : "text-ink";
  const rel = d === 0 ? "today" : d === 1 ? "tomorrow" : d < 0 ? `${-d}d overdue` : d <= 60 ? `in ${d}d` : "";
  return (
    <span className={tone}>
      {shortDate(date)}
      {rel && !done && <span className="ml-1 text-xs font-normal">({rel})</span>}
    </span>
  );
}

/** One checklist row. `school` shows which school it belongs to (on the all-schools plan). */
export function TaskItem({ task, school }: { task: Task; school?: { id: string; name: string } | null }) {
  return (
    <li className={`flex items-start gap-3 py-3 ${task.done ? "opacity-60" : ""}`}>
      <form action={toggleTask}>
        <input type="hidden" name="taskId" value={task.id} />
        <input type="hidden" name="done" value={task.done ? "false" : "true"} />
        <button
          type="submit"
          aria-label={task.done ? "Mark not done" : "Mark done"}
          className={`mt-0.5 flex h-5 w-5 items-center justify-center rounded border text-xs ${
            task.done ? "border-good bg-good text-surface" : "border-line bg-surface hover:border-brand"
          }`}
        >
          {task.done ? "✓" : ""}
        </button>
      </form>
      <div className="min-w-0 flex-1">
        <p className={`font-medium ${task.done ? "line-through" : ""}`}>
          {task.url ? (
            <a href={task.url} target="_blank" rel="noopener noreferrer" className="hover:text-brand">
              {task.title} <span className="text-xs text-muted">↗</span>
            </a>
          ) : (
            task.title
          )}
        </p>
        {task.detail && <p className="mt-0.5 text-sm text-muted">{task.detail}</p>}
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
          <Due date={task.dueDate} done={task.done} />
          <span>{OWNER_LABEL[task.owner]}</span>
          <span>{CATEGORY_LABEL[task.category]}</span>
          {school && (
            <Link href={`/schools/${school.id}`} className="text-brand hover:underline">
              {school.name}
            </Link>
          )}
          {task.source === "manual" && (
            <form action={deleteTask} className="inline">
              <input type="hidden" name="taskId" value={task.id} />
              <button type="submit" className="hover:text-danger">
                Remove
              </button>
            </form>
          )}
        </div>
      </div>
    </li>
  );
}
