import { eq } from "drizzle-orm";
import Link from "next/link";
import { getDb, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { hasAgreed } from "@/lib/agreements";
import { asColorMode, asTheme } from "@/lib/appearance";
import { agreementStatement, legalReady } from "@/lib/legal";
import { buildPath } from "@/lib/parent-path";
import { pathFacts } from "@/lib/parent-path-facts";
import { getFamilyProfile, getStudentProfile } from "@/lib/profile";
import { profileAiEnabled } from "@/lib/profile-ai";
import { resumeReadingAvailable } from "@/lib/resume-import";
import { Wordmark } from "@/components/ui";
import { WelcomeFlow, type StartAt } from "./welcome-flow";

export const metadata = { title: "Welcome · Keep Your Kidneys" };

/**
 * First sign-in, for everyone who hasn't been welcomed yet (the app layout sends them here):
 *   1. hello: why we're here (the itemized receipt), then name, look and the agreement
 *   2. parents: six quick taps (the lean: merit, need or both) → their path, with the student's invite
 *      students: invite a parent (only if the family has none) → resume or by hand
 * ?step=quiz | path | routes reopens a later part (links from Home).
 */
export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  const user = await requireUser();
  const { step } = await searchParams;
  const db = await getDb();
  const [household, members] = await Promise.all([
    db.query.households.findFirst({ where: eq(schema.households.id, user.householdId) }),
    db.query.users.findMany({ where: eq(schema.users.householdId, user.householdId) }),
  ]);
  const isParent = user.role === "parent";
  const needAgree = legalReady() && !(await hasAgreed(user));
  const student = members.find((m) => m.role === "student");
  const inviter = user.invitedById ? members.find((m) => m.id === user.invitedById) : undefined;

  const family = isParent ? await getFamilyProfile(user.householdId) : {};
  const facts = isParent ? await pathFacts(user.householdId, family) : null;
  const kidProfile = isParent && student ? await getStudentProfile(student.id) : undefined;
  const welcomed = Boolean(user.welcomedAt && user.name);
  const startAt: StartAt =
    welcomed && (step === "quiz" || step === "path" || step === "routes") ? step : "hello";

  return (
    <main className="flex flex-1 justify-center px-4 py-10 sm:py-14">
      <div className="w-full max-w-2xl">
        <div className="mb-8 flex items-center justify-between">
          <Wordmark className="text-xl" />
          {welcomed && (
            <Link href="/" className="text-sm text-muted hover:text-ink">
              Back to the app
            </Link>
          )}
        </div>
        <WelcomeFlow
          role={user.role}
          startAt={startAt}
          name={user.name}
          householdName={household?.name === "Our family" ? "" : (household?.name ?? "")}
          invitedBy={inviter?.name.split(" ")[0] || null}
          theme={asTheme(user.theme)}
          mode={asColorMode(user.colorMode)}
          agreement={needAgree ? agreementStatement(isParent ? "parent" : "student") : null}
          // parents
          family={family}
          quizDone={(family.walkthroughDone ?? []).includes("quiz")}
          path={facts ? buildPath(family, facts) : []}
          kid={student ? { id: student.id, first: student.name.split(" ")[0] || "your student", joined: Boolean(student.lastLoginAt), hasProfile: Boolean(kidProfile && Object.keys(kidProfile.data).length > 2) } : null}
          // students
          hasParent={members.some((m) => m.role === "parent")}
          resumeOn={resumeReadingAvailable()}
          resumeSample={!profileAiEnabled()}
        />
      </div>
    </main>
  );
}
