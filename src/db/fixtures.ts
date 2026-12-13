import "server-only";
import { getDb, schema } from "@/db";
import type { Role } from "@/db/schema";

// Test data for local development. Uses the reserved `.test` domain so
// nothing here can ever be a real address. As features land (student
// profile, schools, aid), add their fixture rows here so every screen has
// realistic data after a reset.

export const FIXTURE_HOUSEHOLD = { id: "fixture-household", name: "The Example Family" };

type FixtureUser = { id: string; email: string; name: string; role: Role; joined: boolean; note: string };

export const FIXTURE_USERS: FixtureUser[] = [
  {
    id: "fixture-parent",
    email: "parent@example.test",
    name: "Pat Example",
    role: "parent",
    joined: true,
    note: "Parent: sees everything, including finances",
  },
  {
    id: "fixture-student",
    email: "student@example.test",
    name: "Sam Example",
    role: "student",
    joined: true,
    note: "Student: no finances",
  },
  {
    id: "fixture-parent-2",
    email: "parent2@example.test",
    name: "Jordan Example",
    role: "parent",
    joined: false,
    note: "Second parent, invite still pending",
  },
];

export const FIXTURE_SCHOOLS = [
  { id: "fixture-school-1", name: "Rice University", program: "", city: "Houston", state: "TX", website: "https://www.rice.edu/", status: "admitted" as const, notes: "Loved the residential colleges on the visit.", addedById: "fixture-student" },
  { id: "fixture-school-2", name: "Purdue University", program: "College of Engineering", city: "West Lafayette", state: "IN", website: "https://www.purdue.edu/", status: "applied" as const, notes: "", addedById: "fixture-parent" },
  { id: "fixture-school-3", name: "Baylor University", program: "", city: "Waco", state: "TX", website: "https://www.baylor.edu/", status: "considering" as const, notes: "", addedById: "fixture-student" },
];

/** Inserts the fixture family if it isn't there. Safe to call repeatedly. */
export async function seedFixtures(): Promise<void> {
  const db = await getDb();
  await db.insert(schema.households).values(FIXTURE_HOUSEHOLD).onConflictDoNothing();
  await db
    .insert(schema.users)
    .values(
      FIXTURE_USERS.map((u) => ({
        id: u.id,
        householdId: FIXTURE_HOUSEHOLD.id,
        email: u.email,
        name: u.name,
        role: u.role,
        invitedById: u.id === "fixture-parent" ? null : "fixture-parent",
        lastLoginAt: u.joined ? new Date("2026-12-01T12:00:00Z") : null,
      })),
    )
    .onConflictDoNothing();
  await db
    .insert(schema.schools)
    .values(FIXTURE_SCHOOLS.map((s) => ({ ...s, householdId: FIXTURE_HOUSEHOLD.id, updatedById: s.addedById })))
    .onConflictDoNothing();
}

/** Wipes ALL local data (every household, user, session, link) and reseeds. */
export async function resetToFixtures(): Promise<void> {
  const db = await getDb();
  await db.delete(schema.loginTokens);
  await db.delete(schema.households); // cascades to users and sessions
  await seedFixtures();
}
