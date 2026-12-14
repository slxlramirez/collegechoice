import { asc } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb, schema } from "@/db";
import { FIXTURE_USERS, seedFixtures } from "@/db/fixtures";
import { getCurrentUser } from "@/lib/auth";
import { devLoginEnabled } from "@/lib/dev";
import { Badge, Button, Card, Wordmark } from "@/components/ui";
import { devReset, devSignInAs } from "./actions";

export const metadata = { title: "Dev sign-in · Keep Your Kidneys" };

export default async function DevPage() {
  if (!devLoginEnabled()) notFound();
  await seedFixtures();

  const db = await getDb();
  const me = await getCurrentUser();
  const households = await db.query.households.findMany({ orderBy: [asc(schema.households.createdAt)] });
  const users = await db.query.users.findMany({ orderBy: [asc(schema.users.createdAt)] });
  const notes = new Map(FIXTURE_USERS.map((u) => [u.id, u.note]));

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-12">
      <div className="flex items-center justify-between">
        <Wordmark className="text-2xl" />
        <Badge tone="accent">Local dev only</Badge>
      </div>
      <h1 className="mt-8 font-display text-3xl">Sign in as…</h1>
      <p className="mt-1 text-muted">
        No email needed. This page doesn&apos;t exist in production builds.
        {me && (
          <>
            {" "}
            You&apos;re currently <span className="text-ink">{me.name || me.email}</span>.
          </>
        )}
      </p>

      <div className="mt-6 space-y-6">
        {households.map((h) => (
          <Card key={h.id} padded={false}>
            <p className="border-b border-line px-5 py-3 text-sm font-semibold">{h.name}</p>
            <ul className="divide-y divide-line">
              {users
                .filter((u) => u.householdId === h.id)
                .map((u) => (
                  <li key={u.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {u.name || "(no name yet)"}{" "}
                        <Badge tone={u.role === "parent" ? "accent" : "neutral"}>{u.role}</Badge>
                        {!u.lastLoginAt && (
                          <span className="ml-1">
                            <Badge>invite pending</Badge>
                          </span>
                        )}
                      </p>
                      <p className="truncate text-sm text-muted">{notes.get(u.id) ?? u.email}</p>
                    </div>
                    <form action={devSignInAs}>
                      <input type="hidden" name="userId" value={u.id} />
                      <Button type="submit" variant={me?.id === u.id ? "secondary" : "primary"}>
                        {me?.id === u.id ? "Current" : "Sign in"}
                      </Button>
                    </form>
                  </li>
                ))}
            </ul>
          </Card>
        ))}
      </div>

      <Card className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold">Reset local data</p>
          <p className="text-sm text-muted">Deletes everything in the local database and reloads the fixtures.</p>
        </div>
        <form action={devReset}>
          <Button type="submit" variant="secondary">
            Reset to fixtures
          </Button>
        </form>
      </Card>
    </main>
  );
}
