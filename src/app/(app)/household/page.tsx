import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { familyAgreements } from "@/lib/agreements";
import { legalReady } from "@/lib/legal";
import { Badge, Card } from "@/components/ui";
import { cancelInvite } from "./actions";
import { InviteForm, ResendButton } from "./invite-forms";
import { PageHeader } from "@/components/brand";

export const metadata = { title: "Family · Keep Your Kidneys" };

export default async function HouseholdPage() {
  const user = await requireUser();
  const db = await getDb();
  const household = await db.query.households.findFirst({ where: eq(schema.households.id, user.householdId) });
  const members = await db.query.users.findMany({
    where: eq(schema.users.householdId, user.householdId),
    orderBy: [asc(schema.users.createdAt)],
  });
  const isParent = user.role === "parent";
  // a student who started the family brings in a parent; once there is one, only parents invite
  const studentMayInvite = !isParent && !members.some((m) => m.role === "parent");
  const agreed = isParent ? await familyAgreements(user.householdId, members.map((m) => m.id)) : new Map();

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Family" title={household?.name ?? "Your family"} lede="Everyone in your family workspace, and who can see what." />

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="rounded-2xl border border-line bg-surface">
          <ul className="divide-y divide-line">
            {members.map((m) => {
              const pending = !m.lastLoginAt;
              return (
                <li key={m.id} className="flex items-start gap-3 px-4 py-4 sm:px-6">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-paper font-display">
                    {(m.name || m.email).charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {m.name || "—"} {m.id === user.id && <span className="text-sm text-muted">(you)</span>}
                    </p>
                    <p className="truncate text-sm text-muted">{m.email}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                      <Badge tone={m.role === "parent" ? "accent" : "neutral"}>
                        {m.role === "parent" ? "Parent" : "Student"}
                      </Badge>
                      {pending ? <Badge>Invite pending</Badge> : <Badge tone="good">Joined</Badge>}
                      {pending && (isParent || m.invitedById === user.id) && (
                        <>
                          <ResendButton userId={m.id} />
                          <form action={cancelInvite}>
                            <input type="hidden" name="userId" value={m.id} />
                            <button type="submit" className="text-sm text-muted hover:text-danger">
                              Cancel
                            </button>
                          </form>
                        </>
                      )}
                    </div>
                    {isParent && legalReady() && !pending && (
                      <p className="mt-1.5 text-xs text-muted">
                        {agreed.get(m.id)
                          ? `Agreed to Terms ${agreed.get(m.id)!.termsVersion} and Privacy ${agreed.get(m.id)!.privacyVersion} on ${agreed
                              .get(m.id)!
                              .acceptedAt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" })}`
                          : "Hasn't agreed to the Terms and Privacy Policy yet"}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {isParent ? (
          <Card>
            <h2 className="font-display text-xl font-bold tracking-tight">Invite someone</h2>
            <p className="mb-4 mt-1 text-sm text-muted">
              They get an email with a sign-in link. Students never see finances.
            </p>
            <InviteForm />
          </Card>
        ) : studentMayInvite ? (
          <Card>
            <h2 className="font-display text-xl font-bold tracking-tight">Invite a parent</h2>
            <p className="mb-4 mt-1 text-sm text-muted">
              A parent or guardian handles the money side: budget, savings, the FAFSA. Privately: you won&apos;t see their numbers. They&apos;ll see
              your schools and profile.
            </p>
            <InviteForm fixedRole="parent" />
          </Card>
        ) : (
          <Card>
            <h2 className="font-display text-xl font-bold tracking-tight">Who can see what</h2>
            <p className="mt-1 text-sm text-muted">
              You and your parents share your profile, schools, aid checklists and fit scores. Family finances are
              parent-only.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
