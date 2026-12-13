import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getStudentProfile } from "@/lib/profile";
import { profileAiEnabled } from "@/lib/profile-ai";
import { Wordmark } from "@/components/ui";
import { Wizard } from "./wizard";

export const metadata = { title: "Your profile · College Choice" };

// The student's walkthrough. Parents see the profile at /profile instead.
export default async function OnboardingPage() {
  const user = await requireUser();
  if (!user.name) redirect("/welcome");
  if (user.role !== "student") redirect("/profile");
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
        />
      </main>
    </div>
  );
}
