import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { STATUS_LABELS, STATUS_TONES, displayHost } from "@/lib/schools";
import { Badge, Card } from "@/components/ui";
import { DeleteSchoolButton, EditSchoolForm } from "../school-form";

export const metadata = { title: "School · College Choice" };

export default async function SchoolPage({ params }: PageProps<"/schools/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const db = await getDb();
  const school = await db.query.schools.findFirst({
    where: and(eq(schema.schools.id, id), eq(schema.schools.householdId, user.householdId)),
  });
  if (!school) notFound();

  const people = await db.query.users.findMany({ where: eq(schema.users.householdId, user.householdId) });
  const who = (uid: string | null) => {
    const p = people.find((m) => m.id === uid);
    return p ? (p.id === user.id ? "you" : p.name || p.email) : "someone";
  };
  const fmt = (d: Date) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" });

  return (
    <div className="space-y-6">
      <Link href="/schools" className="text-sm text-muted hover:text-ink">
        ← All schools
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">{school.name}</h1>
          {school.program && <p className="mt-1 text-ink">{school.program}</p>}
          <p className="mt-1 text-muted">
            {[school.city, school.state].filter(Boolean).join(", ")}
            {school.website && (school.city || school.state) && " · "}
            {school.website && (
              <a href={school.website} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
                {displayHost(school.website)}
              </a>
            )}
          </p>
        </div>
        <Badge tone={STATUS_TONES[school.status]}>{STATUS_LABELS[school.status]}</Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <Card>
          <EditSchoolForm school={school} />
        </Card>
        <div className="space-y-4 self-start">
          <Card className="text-sm text-muted">
            <p>
              Added by {who(school.addedById)} on {fmt(school.createdAt)}.
            </p>
            {school.updatedAt.getTime() - school.createdAt.getTime() > 1000 && (
              <p className="mt-1">
                Last edited by {who(school.updatedById)} on {fmt(school.updatedAt)}.
              </p>
            )}
            <p className="mt-3">Everyone in the family can see and edit this school.</p>
          </Card>
          <DeleteSchoolButton schoolId={school.id} name={school.name} />
        </div>
      </div>
    </div>
  );
}
