import Link from "next/link";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { docTitle, sharedFiles } from "@/lib/file-vault";
import { getFamilyProfile, getStudentProfile, householdStudent } from "@/lib/profile";
import { profileAiEnabled } from "@/lib/profile-ai";
import { loadHelpers } from "@/lib/scholarship-helper";
import { IN_PROGRESS, isTracked } from "@/lib/scholarship-status";
import { Card } from "@/components/ui";
import { ScholarshipList } from "./scholarship-list";
import { TrackedGrid } from "./tracked-grid";
import { NextUp } from "./next-up";
import { PageHeader, SectionTitle } from "@/components/brand";
import type { Row } from "./shared";

export const metadata = { title: "Scholarships · Keep Your Kidneys" };

export default async function ScholarshipsPage() {
  const user = await requireUser();
  const db = await getDb();
  const [all, family, student, shared] = await Promise.all([
    db.query.scholarships.findMany({ where: eq(schema.scholarships.householdId, user.householdId), orderBy: [asc(schema.scholarships.deadline)] }),
    getFamilyProfile(user.householdId),
    householdStudent(user.householdId),
    sharedFiles(user.householdId),
  ]);
  // what a student may know about a shared document: its name and kind, nothing else
  const docs = shared.map((f) => ({ id: f.id, docType: f.docType, title: docTitle(f), filename: f.filename }));
  const profile = student ? await getStudentProfile(student.id) : undefined;
  const taskIds = all.map((s) => s.taskId).filter((id): id is string => !!id);
  const tasks = taskIds.length
    ? await db.query.tasks.findMany({
        where: and(eq(schema.tasks.householdId, user.householdId), inArray(schema.tasks.id, taskIds)),
        columns: { id: true, done: true },
      })
    : [];
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const helpers = await loadHelpers(user.householdId, all.filter((s) => isTracked(s.status)).map((s) => s.id));
  const rows: Row[] = all.map((s) => {
    const t = s.taskId ? taskById.get(s.taskId) : undefined;
    return { ...s, task: t ? { done: t.done } : null, helper: helpers.get(s.id) ?? null };
  });
  const tracked = rows.filter((r) => isTracked(r.status));
  const found = rows.filter((r) => !isTracked(r.status));
  const first = profile?.data.preferredName || student?.name.split(" ")[0] || "the student";
  const isStudent = user.role === "student";

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Money that travels with you"
        title="Scholarships"
        lede={
          <>
            Outside money that goes with {isStudent ? "you" : first} to any school. <strong className="text-ink">Track</strong> the ones worth
            applying for: each lands on the game plan with its deadline and shows up in today&apos;s one thing, and its row opens an
            application helper for the essays. Check off its
            &ldquo;Apply&rdquo; to-do and it&apos;s marked submitted; mark it <strong className="text-ink">Won</strong> and it closes the gap at every school.
          </>
        }
      />

      {student && !profile?.data.gender && (
        <Card className="flex flex-col gap-3 border-accent/40 bg-accent-soft text-sm sm:flex-row sm:items-center sm:justify-between">
          <span>
            <strong>Some of these are only for women, or only for men.</strong> Add {isStudent ? "your" : `${first}'s`} gender to the profile and the
            fits get re-checked.
          </span>
          <Link href={isStudent ? "/profile" : "/profile?view=student"} className="shrink-0 font-semibold text-accent underline">
            Set it on the profile →
          </Link>
        </Card>
      )}
      {!profile?.completedAt && (
        <Card className="border-accent/40 bg-accent-soft text-sm">
          The fits get much better once the student profile is filled in.{" "}
          {isStudent ? (
            <Link href="/onboarding" className="font-semibold text-accent underline">
              Finish your profile →
            </Link>
          ) : (
            <span>{student ? `${first} fills it in when they sign in.` : "Your student fills it in once you invite them."}</span>
          )}
        </Card>
      )}

      <section>
        <SectionTitle count={tracked.length}>Going for</SectionTitle>
        <NextUp rows={tracked.filter((r) => IN_PROGRESS.includes(r.status))} role={user.role} student={first} docs={docs} />
        <TrackedGrid rows={tracked} whose={isStudent ? "your" : `${first}'s`} role={user.role} student={first} docs={docs} />
      </section>

      <section>
        <SectionTitle count={found.length}>Everything we found</SectionTitle>
        <p className="-mt-2 mb-3 text-sm text-muted">
          Local (San Antonio, Bexar County), Texas and national, ranked against {isStudent ? "your" : `${first}'s`} profile. Click a row for who can
          apply and what it takes.
        </p>
        <ScholarshipList rows={found} found={rows.length} meritDefault={family.aidPreference === "merit_first"} aiOn={profileAiEnabled()} role={user.role} docs={docs} />
      </section>
    </div>
  );
}
