import { after } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { needsEnrichment, scheduleEnrichment } from "@/lib/enrich";
import { loadSchoolRows } from "@/lib/school-data";
import { AddSchoolForm } from "./school-form";
import { SchoolsTable } from "./schools-table";
import { SchoolsTabs } from "./tabs";

export const metadata = { title: "Schools · College Choice" };

export default async function SchoolsPage() {
  const user = await requireUser();
  const db = await getDb();

  // pick up schools that were never researched (or were queued when the server restarted)
  const all = await db.query.schools.findMany({ where: eq(schema.schools.householdId, user.householdId) });
  const todo = all.filter(needsEnrichment).map((s) => s.id);
  if (todo.length) after(() => scheduleEnrichment(todo));

  const rows = await loadSchoolRows(user.householdId, user);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">Schools</h1>
          <p className="mt-1 text-muted">
            {user.role === "student"
              ? "Your list. Your parents see it too and can help keep it up to date."
              : "The family's list. Everyone in the family can add schools and keep them up to date."}
          </p>
        </div>
        <SchoolsTabs active="table" />
      </div>

      <details className="group rounded-2xl border border-line bg-surface">
        <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3 font-semibold">
          <span>+ Add a school</span>
          <span className="text-sm font-normal text-muted group-open:hidden">
            We look up its logo, location, deadlines, aid and scholarships automatically.
          </span>
        </summary>
        <div className="max-w-xl px-5 pb-5">
          <AddSchoolForm />
        </div>
      </details>

      <SchoolsTable rows={rows} />
    </div>
  );
}
