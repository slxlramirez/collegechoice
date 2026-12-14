import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { getFamilyProfile, getStudentProfile, householdStudent } from "@/lib/profile";
import { profileAiEnabled } from "@/lib/profile-ai";
import { Card } from "@/components/ui";
import { ScholarshipList } from "./scholarship-list";
import { PageHeader } from "@/components/brand";

export const metadata = { title: "Scholarships · Keep Your Kidneys" };

export default async function ScholarshipsPage() {
  const user = await requireUser();
  const db = await getDb();
  const [rows, family, student] = await Promise.all([
    db.query.scholarships.findMany({ where: eq(schema.scholarships.householdId, user.householdId), orderBy: [asc(schema.scholarships.deadline)] }),
    getFamilyProfile(user.householdId),
    householdStudent(user.householdId),
  ]);
  const profile = student ? await getStudentProfile(student.id) : undefined;

  return (
    <div className="space-y-6">
      <div>
        <PageHeader eyebrow="Money that travels with you" title="Scholarships" />
        <p className="mt-3 max-w-2xl text-muted">
          Outside money that goes with {student?.name.split(" ")[0] ?? "the student"} to any school: local (San Antonio, Bexar
          County), Texas and national. Ranked against the profile. Mark one <strong>Applying</strong> and it lands on the game
          plan with its deadline; mark it <strong>Won</strong> and it closes the gap at every school.
        </p>
      </div>
      {!profile?.completedAt && (
        <Card className="border-accent/40 bg-accent-soft text-sm">
          The fits get much better once the student profile is filled in.{" "}
          {user.role === "student" ? (
            <Link href="/onboarding" className="font-semibold text-accent underline">
              Finish your profile →
            </Link>
          ) : (
            <span>{student?.name.split(" ")[0] ?? "Your student"} fills it in when they sign in.</span>
          )}
        </Card>
      )}
      <ScholarshipList rows={rows} meritDefault={family.aidPreference !== "need_first"} aiOn={profileAiEnabled()} />
    </div>
  );
}
