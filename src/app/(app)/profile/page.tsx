import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { ONBOARDING_STEPS, getFamilyProfile, getStudentProfile, householdStudent } from "@/lib/profile";
import { MAX_READS, profileAiEnabled } from "@/lib/profile-ai";
import { Card } from "@/components/ui";
import { FamilyForm } from "./family-form";
import { RefreshRead } from "./refresh-read";

export const metadata = { title: "Profile · College Choice" };

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  if (value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length)) return null;
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[12rem_1fr]">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-sm">{value}</dd>
    </div>
  );
}

/** Parents: their own family profile (with the 529) or the student's. */
function ParentTabs({ on, studentFirst }: { on: "family" | "student"; studentFirst: string | null }) {
  const tab = (href: string, label: string, active: boolean) => (
    <Link href={href} className={`rounded-lg px-3 py-1.5 font-semibold ${active ? "bg-brand text-brand-ink" : "text-muted hover:text-ink"}`}>
      {label}
    </Link>
  );
  return (
    <div className="inline-flex gap-1 rounded-xl border border-line bg-surface p-1 text-sm">
      {tab("/profile", "Parent profile", on === "family")}
      {studentFirst && tab("/profile?view=student", `${studentFirst}'s profile`, on === "student")}
    </div>
  );
}

export default async function ProfilePage({ searchParams }: PageProps<"/profile">) {
  const user = await requireUser();
  const sp = await searchParams;
  const student = user.role === "student" ? user : await householdStudent(user.householdId);
  const studentFirst = student ? student.name.split(" ")[0] || null : null;

  if (user.role === "parent" && sp.view !== "student") {
    const family = await getFamilyProfile(user.householdId);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium uppercase tracking-widest text-accent">Parents only</p>
            <h1 className="mt-1 font-display text-3xl">Parent profile</h1>
            <p className="mt-1 max-w-2xl text-muted">
              Your family&apos;s answers: aid preference, income band, budget, employers and affiliations, and the 529. Students can&apos;t
              open this, and nothing here shows in their view unless you share the 529 below.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/onboarding" className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-brand-ink">
              Walk me through it
            </Link>
            <ParentTabs on="family" studentFirst={studentFirst} />
          </div>
        </div>
        <Card className="max-w-3xl">
          <FamilyForm initial={family} studentName={studentFirst} />
        </Card>
      </div>
    );
  }

  if (!student) {
    return <Card className="text-muted">No student in the family yet. Invite one from the Family page.</Card>;
  }
  const row = await getStudentProfile(student.id);
  const p = row?.data ?? {};
  const first = p.preferredName || student.name.split(" ")[0];
  const isStudent = user.id === student.id;
  const done = row?.stepsDone.length ?? 0;
  const read = row?.coachRead;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">{isStudent ? "Your profile" : `${first}'s profile`}</h1>
          <p className="mt-1 text-muted">
            {done}/{ONBOARDING_STEPS.length} sections filled in
            {row?.completedAt ? " · complete" : ""}. Scholarship matches and recommendations come from this.
          </p>
        </div>
        {isStudent ? (
          <Link href="/onboarding" className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink">
            {row?.completedAt ? "Edit in the walkthrough" : "Continue the walkthrough →"}
          </Link>
        ) : (
          <ParentTabs on="student" studentFirst={studentFirst} />
        )}
      </div>

      {read ? (
        <Card className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-accent">Coach&apos;s read</p>
            {profileAiEnabled() && (row?.coachReads ?? 0) < MAX_READS && <RefreshRead />}
          </div>
          <p className="font-display text-xl">{read.headline}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              ["💪 What stands out", read.strengths],
              ["🧵 The story", read.storyThemes],
              ["💰 Scholarship angles", read.scholarshipAngles],
              ["🤔 Questions to answer next", read.followUps],
            ].map(([t, items]) => (
              <div key={t as string}>
                <p className="text-sm font-semibold">{t as string}</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted">
                  {(items as string[]).map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Card>
      ) : (
        row?.completedAt && profileAiEnabled() && (
          <Card className="flex items-center justify-between gap-3 text-sm">
            <span className="text-muted">No coach&apos;s read yet.</span>
            <RefreshRead label="Get the coach's read" />
          </Card>
        )
      )}

      {!row ? (
        <Card className="text-muted">
          {isStudent ? (
            <>Nothing here yet. <Link href="/onboarding" className="text-brand underline">Start the walkthrough</Link>; it takes about ten minutes.</>
          ) : (
            `${first} hasn't started yet. It starts automatically the next time they sign in.`
          )}
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <h2 className="font-semibold">Basics & numbers</h2>
            <dl className="mt-2 divide-y divide-line">
              <Row label="High school" value={[p.highSchool, p.city, p.county && `${p.county} County`].filter(Boolean).join(", ")} />
              <Row label="Graduating" value={p.gradYear} />
              <Row label="GPA" value={[p.gpaUnweighted && `${p.gpaUnweighted} unweighted`, p.gpaWeighted && `${p.gpaWeighted} weighted`].filter(Boolean).join(" · ")} />
              <Row label="Class rank" value={p.classRank} />
              <Row label="Tests" value={[p.sat && `SAT ${p.sat}`, p.act && `ACT ${p.act}`, p.psat && `PSAT ${p.psat}`].filter(Boolean).join(" · ")} />
              <Row label="National Merit" value={p.nationalMerit && p.nationalMerit !== "unknown" ? p.nationalMerit : undefined} />
              <Row label="AP / IB" value={p.apCourses} />
              <Row label="Dual credit" value={p.dualCredit} />
            </dl>
          </Card>
          <Card>
            <h2 className="font-semibold">Where they&apos;re headed</h2>
            <dl className="mt-2 divide-y divide-line">
              <Row label="Majors" value={p.majors} />
              <Row label="Career goal" value={p.careerGoal} />
              <Row label="Why" value={p.whyMajor} />
              <Row label="Proud of building" value={p.somethingBuilt} />
              <Row label="In ten years" value={p.dream} />
              <Row label="Three words" value={p.threeWords} />
              <Row label="Wants in a college" value={p.priorities?.join(" · ")} />
            </dl>
          </Card>
          <Card>
            <h2 className="font-semibold">Activities</h2>
            <ul className="mt-2 divide-y divide-line">
              {(p.activities ?? []).map((a, i) => (
                <li key={i} className="py-2 text-sm">
                  <p className="font-medium">{a.name} <span className="font-normal text-muted">· {a.type}{a.role ? ` · ${a.role}` : ""}{a.grades ? ` · ${a.grades}` : ""}{a.hoursPerWeek ? ` · ${a.hoursPerWeek} h/wk` : ""}</span></p>
                  {a.impact && <p className="text-muted">{a.impact}</p>}
                </li>
              ))}
              {!p.activities?.length && <li className="py-2 text-sm text-muted">None yet.</li>}
            </ul>
          </Card>
          <Card>
            <h2 className="font-semibold">Honors & unlockers</h2>
            <ul className="mt-2 divide-y divide-line">
              {(p.honors ?? []).map((h, i) => (
                <li key={i} className="py-2 text-sm">{h.name} <span className="text-muted">· {h.level}{h.year ? ` · ${h.year}` : ""}</span></li>
              ))}
            </ul>
            <dl className="mt-2 divide-y divide-line border-t border-line">
              <Row label="First-generation" value={p.firstGen && p.firstGen !== "skip" ? p.firstGen : undefined} />
              <Row label="Military family" value={p.militaryFamily && p.militaryFamily !== "skip" ? p.militaryFamily : undefined} />
              <Row label="Scouting" value={p.scouting && p.scouting !== "none" ? p.scouting : undefined} />
              <Row label="Heritage" value={p.heritage} />
              <Row label="Languages" value={p.languages} />
              <Row label="Faith community" value={p.faith} />
              <Row label="Other" value={p.otherAffiliations} />
            </dl>
          </Card>
        </div>
      )}
    </div>
  );
}
