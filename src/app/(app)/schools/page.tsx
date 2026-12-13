import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { SCHOOL_STATUSES } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { STATUS_LABELS, STATUS_TONES, displayHost } from "@/lib/schools";
import { Badge, Card } from "@/components/ui";
import { AddSchoolForm } from "./school-form";

export const metadata = { title: "Schools · College Choice" };

export default async function SchoolsPage() {
  const user = await requireUser();
  const db = await getDb();
  const [schools, members] = await Promise.all([
    db.query.schools.findMany({
      where: eq(schema.schools.householdId, user.householdId),
      orderBy: [asc(schema.schools.name)],
    }),
    db.query.users.findMany({ where: eq(schema.users.householdId, user.householdId) }),
  ]);
  const nameOf = new Map(members.map((m) => [m.id, m.id === user.id ? "you" : m.name.split(" ")[0] || m.email]));

  // furthest along first: committed, admitted, … considering
  const rank = (s: (typeof schools)[number]) => -SCHOOL_STATUSES.indexOf(s.status);
  const sorted = [...schools].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-3xl">Schools</h1>
        <p className="mt-1 text-muted">
          {user.role === "student"
            ? "Your list. Your parents see it too and can help keep it up to date."
            : "The family's list. Everyone in the family can add schools and keep them up to date."}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div>
          {sorted.length === 0 ? (
            <Card className="text-muted">No schools yet. Add the first one.</Card>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {sorted.map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/schools/${s.id}`}
                    className="flex h-full flex-col rounded-2xl border border-line bg-surface p-5 transition hover:border-brand/50"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="font-semibold leading-snug">{s.name}</h2>
                      <Badge tone={STATUS_TONES[s.status]}>{STATUS_LABELS[s.status]}</Badge>
                    </div>
                    {s.program && <p className="mt-0.5 text-sm text-ink">{s.program}</p>}
                    <p className="mt-1 text-sm text-muted">
                      {[s.city, s.state].filter(Boolean).join(", ")}
                      {s.website && (s.city || s.state) && " · "}
                      {s.website && displayHost(s.website)}
                    </p>
                    {s.notes && <p className="mt-3 line-clamp-2 text-sm text-muted">{s.notes}</p>}
                    <p className="mt-auto pt-3 text-xs text-muted">
                      Added by {s.addedById ? (nameOf.get(s.addedById) ?? "someone") : "someone"}
                      {s.updatedById && s.updatedById !== s.addedById && (
                        <> · last edited by {nameOf.get(s.updatedById) ?? "someone"}</>
                      )}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Card className="self-start">
          <h2 className="font-semibold">Add a school</h2>
          <p className="mb-4 mt-1 text-sm text-muted">Add notes and change the status any time from the school&apos;s page.</p>
          <AddSchoolForm />
        </Card>
      </div>
    </div>
  );
}
