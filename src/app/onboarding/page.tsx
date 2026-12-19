import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { requireAgreed } from "@/lib/agreements";
import { getAppeal } from "@/lib/appeal";
import { getFamilyProfile, getStudentProfile, householdStudent } from "@/lib/profile";
import { profileAiEnabled } from "@/lib/profile-ai";
import { Wordmark } from "@/components/ui";
import { ParentWizard } from "./parent-wizard";
import { Wizard } from "./wizard";

export const metadata = { title: "Your profile · Keep Your Kidneys" };

// The walkthrough: the student's profile, or for parents the family intake (money, savings,
// connections and, optionally, the special-circumstances story and documents).
export default async function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  const user = await requireUser();
  if (!user.welcomedAt || !user.name) redirect("/welcome");
  await requireAgreed(user);
  if (user.role === "parent") return <ParentOnboarding userName={user.name} householdId={user.householdId} />;
  const profile = await getStudentProfile(user.id);

  return (
    <div className="min-h-dvh bg-paper">
      <header className="mx-auto flex max-w-2xl items-center justify-between px-4 py-5">
        <Link href="/">
          <Wordmark />
        </Link>
        <Link href="/" className="text-sm text-muted hover:text-ink">
          Finish later
        </Link>
      </header>
      <main className="mx-auto max-w-2xl px-4 pb-16">
        <Wizard
          initial={profile?.data ?? {}}
          stepsDone={profile?.stepsDone ?? []}
          firstName={user.name.split(" ")[0]}
          aiOn={profileAiEnabled()}
          fromResume={(await searchParams).from === "resume"}
        />
      </main>
    </div>
  );
}

async function ParentOnboarding({ userName, householdId }: { userName: string; householdId: string }) {
  const [family, appeal, student] = await Promise.all([getFamilyProfile(householdId), getAppeal(householdId), householdStudent(householdId)]);
  return (
    <div className="min-h-dvh bg-paper">
      <header className="mx-auto flex max-w-2xl items-center justify-between px-4 py-5">
        <Link href="/">
          <Wordmark />
        </Link>
        <Link href="/profile" className="text-sm text-muted hover:text-ink">
          Finish later
        </Link>
      </header>
      <main className="mx-auto max-w-2xl px-4 pb-16">
        <ParentWizard
          initial={family}
          story={appeal.answers}
          files={appeal.files.map((f) => ({ id: f.id, filename: f.filename, docType: f.docType, size: f.size }))}
          firstName={userName.split(" ")[0]}
          studentName={student?.name.split(" ")[0] || null}
        />
      </main>
    </div>
  );
}
