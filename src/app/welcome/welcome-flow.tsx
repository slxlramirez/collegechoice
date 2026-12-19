"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { COLOR_MODES, THEMES, THEME_INFO, type ColorMode, type Theme } from "@/lib/appearance";
import { LEAN_COPY, leanOf, type PathStep } from "@/lib/parent-path";
import type { FamilyProfileData } from "@/lib/profile-schema";
import type { ResumeResult } from "@/lib/resume-import";
import { applyAppearance } from "@/components/theme-preview";
import { Button, Card, Input, Label } from "@/components/ui";
import { PathList } from "@/components/path-list";
import { inviteMember, type InviteState } from "../(app)/household/actions";
import { finishWelcome, importMyResume, importStudentResume, saveHello, saveQuiz, skipQuiz, type HelloState, type QuizAnswers } from "./actions";

export type StartAt = "hello" | "quiz" | "path" | "routes";
type Step = "hello" | "about" | "quiz" | "path" | "invite" | "routes";
type Kid = { id: string; first: string; joined: boolean; hasProfile: boolean };

export function WelcomeFlow(props: {
  role: "parent" | "student";
  startAt: StartAt;
  name: string;
  householdName: string;
  invitedBy: string | null;
  theme: Theme;
  mode: ColorMode;
  agreement: string | null;
  family: FamilyProfileData;
  quizDone: boolean;
  path: PathStep[];
  kid: Kid | null;
  hasParent: boolean;
  resumeOn: boolean;
  resumeSample: boolean;
}) {
  const isParent = props.role === "parent";
  const [step, setStep] = useState<Step>(props.startAt);
  const [saved, setSaved] = useState<{ family: FamilyProfileData; path: PathStep[] } | null>(null);
  const [first, setFirst] = useState(props.name.split(" ")[0]);
  // Saving the quiz or sending an invite refreshes the page's data, so once the quiz is done the
  // server's copy is the current one; until then, what saveQuiz returned.
  const family = props.quizDone ? props.family : (saved?.family ?? props.family);
  const path = props.quizDone ? props.path : (saved?.path ?? props.path);

  function go(s: Step) {
    setStep(s);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function afterAbout() {
    if (isParent) {
      if (props.quizDone) {
        void skipQuiz();
        go("path");
      } else go("quiz");
    } else go(props.hasParent ? "routes" : "invite");
  }

  return (
    <div key={step} className="animate-[fadein_.35s_ease-out]">
      {step === "hello" && <Hello isParent={isParent} invitedBy={props.invitedBy} onNext={() => go("about")} />}
      {step === "about" && (
        <About
          isParent={isParent}
          invitedBy={props.invitedBy}
          name={props.name}
          householdName={props.householdName}
          theme={props.theme}
          mode={props.mode}
          agreement={props.agreement}
          onDone={(n) => {
            setFirst(n.split(" ")[0]);
            afterAbout();
          }}
        />
      )}
      {step === "quiz" && (
        <Quiz
          initial={family}
          kid={props.kid?.first ?? null}
          onBack={() => go("about")}
          onSaved={(f, p) => {
            setSaved({ family: f, path: p });
            go("path");
          }}
        />
      )}
      {step === "path" && <PathView first={first} family={family} path={path} kid={props.kid} resumeOn={props.resumeOn} resumeSample={props.resumeSample} onRedo={() => go("quiz")} />}
      {step === "invite" && <InviteParent onNext={() => go("routes")} />}
      {step === "routes" && <Routes first={first} resumeOn={props.resumeOn} resumeSample={props.resumeSample} />}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// 1. Hello: why we're here, as an itemized receipt. The joke is on the price of college and its
//    paperwork, never on the family, and there's no dollar sign anywhere near it.

const RECEIPT: [string, string][] = [
  ["College portals, each with its own password", "11"],
  ["Passwords anyone actually remembers", "2"],
  ["Essays about “a challenge you overcame”", "7"],
  ["Emails from colleges “so excited about you”", "312"],
  ["Forms named in all caps", "FAFSA, CSS, IDOC"],
  ["Scholarships wanting 650 words by Tuesday", "several"],
  ["Times the sticker price went up while you read this", "1, probably"],
  ["Times someone said “we'll just sell a kidney”", "too many"],
];

function Receipt() {
  return (
    <div className="mx-auto max-w-md -rotate-1 rounded-sm border border-line bg-surface px-5 py-5 font-mono text-[13px] shadow-sm sm:px-7">
      <p className="text-center text-xs font-semibold uppercase tracking-[0.2em] text-muted">The college process, itemized</p>
      <p className="mt-1 text-center text-[11px] text-muted">Qty may vary. Stress may not.</p>
      <div className="my-3 border-t border-dashed border-line" />
      <ul className="space-y-2">
        {RECEIPT.map(([what, qty]) => (
          <li key={what} className="flex items-end gap-2">
            <span className="min-w-0">{what}</span>
            <span className="mb-1.5 min-w-4 flex-1 border-b border-dotted border-muted/50" aria-hidden />
            <span className="shrink-0 text-right font-semibold tabular-nums">{qty}</span>
          </li>
        ))}
      </ul>
      <div className="my-3 border-t border-dashed border-line" />
      <p className="flex items-baseline gap-2 text-base font-bold">
        <span>Kidneys you&apos;ll actually sell</span>
        <span className="mb-1 flex-1 border-b border-dotted border-muted/50" aria-hidden />
        <span className="text-good">0</span>
      </p>
      <p className="mt-3 text-center text-[11px] text-muted">Thank you for shopping with higher education.</p>
    </div>
  );
}

function Hello({ isParent, invitedBy, onNext }: { isParent: boolean; invitedBy: string | null; onNext: () => void }) {
  return (
    <section className="space-y-8">
      <div className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{invitedBy ? `${invitedBy} saved you a seat` : "Welcome"}</p>
        <h1 className="mt-2 font-display font-soft text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Good news: you get to keep both kidneys.</h1>
        <p className="mx-auto mt-3 max-w-xl text-muted">
          {isParent
            ? "Every family hears it: “we'll sell a kidney if we have to.” Let's not. Here's what you're up against."
            : "Somebody in your family has definitely joked about selling a kidney to pay for college. We're here so nobody has to. Here's what you're up against."}
        </p>
      </div>
      <Receipt />
      <Card className="mx-auto max-w-xl">
        <p className="font-display text-xl font-bold tracking-tight">Here&apos;s the deal.</p>
        <p className="mt-2 text-muted">
          We can&apos;t make college cheaper. We can make sure you don&apos;t pay a dollar more than you have to: one list of schools, one number per school
          (what&apos;s left to pay after aid), one plan with every deadline, and one thing to do today.
        </p>
        <p className="mt-2 text-muted">
          {isParent
            ? "You handle the money side, privately: your student never sees your numbers. They handle being impressive. We handle the portals, the deadlines and the math. Together."
            : "Your parents handle the money side. You handle being impressive. We handle the eleven portals. Together."}
        </p>
        <Button type="button" onClick={onNext} className="mt-5 w-full sm:w-auto">
          Let&apos;s do this →
        </Button>
      </Card>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// 2. About you: name (and the family's, for parents), a look, and the agreement.

function LookPicker({ theme, mode, onPick }: { theme: Theme; mode: ColorMode; onPick: (t: Theme, m: ColorMode) => void }) {
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium">
        Pick a look <span className="font-normal text-muted">(just for you; change it any time on Profile)</span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {THEMES.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={theme === t}
            onClick={() => onPick(t, mode)}
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition ${theme === t ? "border-brand bg-brand-soft font-semibold" : "border-line hover:border-muted"}`}
          >
            <span data-theme={t} data-mode={mode} className="flex h-5 w-5 items-center justify-center rounded-full border border-line bg-brand">
              <span className="h-2 w-2 rounded-full bg-accent" />
            </span>
            {THEME_INFO[t].name}
          </button>
        ))}
        <span className="mx-1 hidden h-5 w-px bg-line sm:block" aria-hidden />
        <div className="flex rounded-full border border-line p-0.5 text-sm" role="group" aria-label="Light or dark">
          {COLOR_MODES.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => onPick(theme, m)}
              className={`rounded-full px-3 py-1 transition ${mode === m ? "bg-brand text-brand-ink" : "text-muted hover:text-ink"}`}
            >
              {m === "system" ? "Auto" : m === "light" ? "Light" : "Dark"}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function About(props: {
  isParent: boolean;
  invitedBy: string | null;
  name: string;
  householdName: string;
  theme: Theme;
  mode: ColorMode;
  agreement: string | null;
  onDone: (name: string) => void;
}) {
  const [state, action, pending] = useActionState<HelloState, FormData>(saveHello, {});
  const [theme, setTheme] = useState(props.theme);
  const [mode, setMode] = useState(props.mode);
  const [name, setName] = useState(props.name);
  const done = useRef(false);

  useEffect(() => {
    if (state.done && !done.current) {
      done.current = true;
      props.onDone(name.trim());
    }
  }, [state.done, name, props]);

  return (
    <section>
      <StepHead eyebrow="First, the basics" title={props.name ? `${props.name.split(" ")[0]}, right?` : "What should we call you?"} lede={props.name ? (props.invitedBy ? `That's what ${props.invitedBy} put down. Fix it if it's wrong.` : "Fix it if it's wrong.") : "First name is plenty."} />
      <Card className="mt-6">
        <form action={action} className="space-y-5">
          <input type="hidden" name="theme" value={theme} />
          <input type="hidden" name="colorMode" value={mode} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="name">Your name</Label>
              <Input id="name" name="name" required autoFocus={!props.name} autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            {props.isParent && (
              <div>
                <Label htmlFor="householdName">
                  Family name <span className="font-normal text-muted">(optional)</span>
                </Label>
                <Input id="householdName" name="householdName" maxLength={80} defaultValue={props.householdName} placeholder="e.g. The Garcias" />
              </div>
            )}
          </div>
          <LookPicker
            theme={theme}
            mode={mode}
            onPick={(t, m) => {
              setTheme(t);
              setMode(m);
              applyAppearance(t, m);
            }}
          />
          {props.agreement && (
            <label className="flex items-start gap-3 rounded-xl border border-line bg-paper p-3 text-sm">
              <input type="checkbox" name="agree" required className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--brand)]" />
              <span>
                {props.agreement}{" "}
                <span className="text-muted">
                  (
                  <Link href="/terms" target="_blank" className="underline">
                    Terms
                  </Link>
                  ,{" "}
                  <Link href="/privacy" target="_blank" className="underline">
                    Privacy
                  </Link>
                  . Short version: estimates, not advice; your information stays your family&apos;s and is never sold.)
                </span>
              </span>
            </label>
          )}
          {state.error && <p className="text-sm text-danger">{state.error}</p>}
          <Button type="submit" disabled={pending} className="w-full sm:w-auto">
            {pending ? "Saving…" : "Next →"}
          </Button>
        </form>
      </Card>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// 3a. Parents: six quick taps. The lean (merit, need or both) comes out of it.

type Q = {
  key: keyof QuizAnswers;
  eyebrow: string;
  title: (kid: string) => string;
  hint?: (kid: string) => string;
  options: { value: string | number; label: (kid: string) => string; sub?: string }[];
  multi?: boolean;
};

const QUESTIONS: Q[] = [
  {
    key: "payFeeling",
    eyebrow: "A vibe check",
    title: () => "When you picture paying for college, you feel…",
    hint: () => "No wrong answers. This one's so we know how to talk to you.",
    options: [
      { value: "calm", label: () => "😌  Calm. There's a plan, maybe even a 529." },
      { value: "fine", label: () => "🙂  Fine-ish. We'll pay something. Less would be nice." },
      { value: "worried", label: () => "😬  Honestly? Worried. The math doesn't work without help." },
      { value: "avoiding", label: () => "🙈  I've been avoiding the spreadsheet." },
    ],
  },
  {
    key: "incomeBand",
    eyebrow: "Ballpark",
    title: () => "Roughly what does your household make in a year?",
    hint: (kid) => `Ballpark is fine. It tells us whether need-based aid is worth the paperwork. ${kid === "your student" ? "Your student" : kid} never sees this.`,
    options: [
      { value: "under_60k", label: () => "Under $60k" },
      { value: "60_100k", label: () => "$60k–$100k" },
      { value: "100_150k", label: () => "$100k–$150k" },
      { value: "150_250k", label: () => "$150k–$250k" },
      { value: "over_250k", label: () => "Over $250k" },
      { value: "skip", label: () => "Rather not say" },
    ],
  },
  {
    key: "kidsInCollege",
    eyebrow: "Head count",
    title: () => "How many kids will be in college at the same time?",
    hint: () => "Counting this one. Some schools' aid formulas care, so we do too.",
    options: [
      { value: 1, label: () => "Just this one" },
      { value: 2, label: () => "Two" },
      { value: 3, label: () => "Three or more" },
    ],
  },
  {
    key: "tighter",
    eyebrow: "The fine print",
    title: () => "Is money tighter than your tax return makes it look?",
    hint: () =>
      "A job change, medical bills, caring for a family member, a divorce, a rough year for the business. Aid offices can take these into account, and we'll help you ask.",
    options: [
      { value: "yes", label: () => "Yes" },
      { value: "no", label: () => "No" },
      { value: "complicated", label: () => "It's complicated" },
    ],
  },
  {
    key: "aidChoice",
    eyebrow: "The big one",
    title: () => "Which money should we chase first?",
    hint: (kid) =>
      `Merit aid is for what ${kid} does well: grades, talents, activities. Need-based aid is for what your family can pay, through the FAFSA and CSS Profile.`,
    options: [
      { value: "merit_first", label: () => "Merit. Money for what they're great at." },
      { value: "both", label: () => "Both. A dollar's a dollar." },
      { value: "need_first", label: () => "Need-based. Aid based on what we can pay." },
      { value: "unsure", label: () => "No idea. You pick, based on my answers." },
    ],
  },
  {
    key: "goals",
    eyebrow: "Last one",
    title: () => "What would make this a win? Pick any.",
    multi: true,
    options: [
      { value: "scholarships", label: () => "Scholarships worth the essay" },
      { value: "aid", label: () => "Every dollar of aid we qualify for" },
      { value: "real_cost", label: () => "Knowing our real cost at each school" },
      { value: "deadlines", label: () => "Never missing a deadline" },
      { value: "loans", label: () => "Small loans, or none" },
      { value: "on_track", label: (kid) => `${kid === "your student" ? "My kid" : kid} on track, without me becoming the reminder app` },
    ],
  },
];

function Quiz({ initial, kid, onBack, onSaved }: { initial: FamilyProfileData; kid: string | null; onBack: () => void; onSaved: (f: FamilyProfileData, p: PathStep[]) => void }) {
  const k = kid ?? "your student";
  const [n, setN] = useState(-1); // -1 = the intro
  const [a, setA] = useState<QuizAnswers>({
    payFeeling: initial.payFeeling,
    incomeBand: initial.incomeBand,
    kidsInCollege: initial.kidsInCollege != null ? Math.min(3, initial.kidsInCollege) : undefined,
    tighter: initial.tighter,
    aidChoice: initial.aidChoice,
    goals: initial.goals ?? [],
  });
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  if (n === -1) {
    return (
      <section>
        <StepHead
          eyebrow="To do that, we need a little from you"
          title="Six quick taps. No essays."
          lede={`Multiple choice, about a minute, and you can change any answer later. ${kid ? `${kid} never sees these.` : "Your student never sees these."} Then we'll show you your path.`}
        />
        <Card className="mt-6 space-y-3 text-sm text-muted">
          <p>
            <strong className="text-ink">What it&apos;s for:</strong> deciding what we put in front of you first. Merit scholarships, need-based aid, or both.
          </p>
          <p>
            <strong className="text-ink">And from {kid ?? "your student"}:</strong> a resume (or ten minutes by hand). That&apos;s what scholarships match against.
          </p>
        </Card>
        <div className="mt-6 flex gap-3">
          <Button type="button" variant="ghost" onClick={onBack}>
            ← Back
          </Button>
          <Button type="button" onClick={() => setN(0)} className="min-w-40">
            Start →
          </Button>
        </div>
      </section>
    );
  }

  const q = QUESTIONS[n];
  const last = n === QUESTIONS.length - 1;
  const value = a[q.key];

  function pick(v: string | number) {
    if (q.multi) {
      const list = (a.goals ?? []) as string[];
      setA({ ...a, goals: list.includes(v as string) ? list.filter((x) => x !== v) : [...list, v as string] });
      return;
    }
    setA({ ...a, [q.key]: v });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setN((i) => Math.min(i + 1, QUESTIONS.length - 1)), 260);
  }

  function finish() {
    setError("");
    start(async () => {
      const res = await saveQuiz(a);
      if (!res.ok) return setError(res.error);
      onSaved(res.family, res.path);
    });
  }

  return (
    <section>
      <div className="mb-6 flex items-center gap-3">
        <div className="flex flex-1 gap-1.5" aria-label={`Question ${n + 1} of ${QUESTIONS.length}`}>
          {QUESTIONS.map((x, i) => (
            <button
              key={x.key}
              type="button"
              onClick={() => i < n && setN(i)}
              aria-label={`Question ${i + 1}`}
              className={`h-2 flex-1 rounded-full transition ${i < n ? "bg-good" : i === n ? "bg-brand" : "bg-line"}`}
            />
          ))}
        </div>
        <span className="text-xs tabular-nums text-muted">
          {n + 1} of {QUESTIONS.length}
        </span>
      </div>
      <StepHead eyebrow={q.eyebrow} title={q.title(k)} lede={q.hint?.(k)} />
      <div className={`mt-6 grid gap-2.5 ${q.options.length > 4 && !q.multi ? "sm:grid-cols-2" : ""}`}>
        {q.options.map((o) => {
          const on = q.multi ? ((a.goals ?? []) as (string | number)[]).includes(o.value) : value === o.value;
          return (
            <button
              key={String(o.value)}
              type="button"
              aria-pressed={on}
              onClick={() => pick(o.value)}
              className={`rounded-xl border-2 px-4 py-3.5 text-left font-medium transition ${on ? "border-brand bg-brand-soft" : "border-line bg-surface hover:border-brand/50"}`}
            >
              {q.multi && <span className={`mr-2 inline-block w-4 ${on ? "text-brand" : "text-transparent"}`}>✓</span>}
              {o.label(k)}
            </button>
          );
        })}
      </div>
      {error && <p className="mt-4 text-sm text-danger">{error}</p>}
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button type="button" variant="ghost" onClick={() => setN(n - 1)} disabled={pending}>
          ← Back
        </Button>
        {last ? (
          <Button type="button" onClick={finish} disabled={pending} className="min-w-40">
            {pending ? "Working it out…" : "Show me the plan →"}
          </Button>
        ) : (
          value !== undefined && (
            <Button type="button" variant="secondary" onClick={() => setN(n + 1)}>
              Next →
            </Button>
          )
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// 3b. Parents: the lean, the path, and the student's invite.

const FEELING_REPLY: Record<string, string> = {
  calm: "Love a plan. Let's make it cheaper.",
  fine: "Let's make “something” a smaller number.",
  worried: "You're in the right place. We start with the money you don't pay back.",
  avoiding: "Good news: we built the spreadsheet. You just answer questions.",
};

function PathView({ first, family, path, kid, resumeOn, resumeSample, onRedo }: { first: string; family: FamilyProfileData; path: PathStep[]; kid: Kid | null; resumeOn: boolean; resumeSample: boolean; onRedo: () => void }) {
  const lean = leanOf(family);
  const copy = LEAN_COPY[lean];
  // Ask for the student's invite only if there wasn't one when this opened; the card then stays to
  // show "sent" (the invite refreshes the page data, so `kid` arrives at the same moment).
  const [askInvite] = useState(!kid);
  // likewise the resume card: once offered, it stays to show what was found
  const [kidHadProfile] = useState(kid?.hasProfile ?? false);
  const [invited, setInvited] = useState<{ id: string; first: string } | null>(null);
  const student = kid ?? (invited ? { id: invited.id, first: invited.first, joined: false, hasProfile: false } : null);
  const kidName = student?.first ?? "your student";
  const steps = path;

  return (
    <section className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">Your lean: {copy.eyebrow.toLowerCase()}</p>
        <h1 className="mt-2 font-display font-soft text-4xl font-bold leading-tight tracking-tight">{copy.title}</h1>
        {family.payFeeling && <p className="mt-2 font-display text-lg">{FEELING_REPLY[family.payFeeling]}</p>}
        <p className="mt-2 text-muted">{copy.body(kidName)}</p>
        <p className="mt-2 text-xs text-muted">
          {family.aidChoice === "unsure" ? "We picked this from your answers. " : ""}
          Change it any time on{" "}
          <Link href="/finances" className="underline">
            Finances
          </Link>{" "}
          or{" "}
          <button type="button" onClick={onRedo} className="underline">
            redo the six taps
          </button>
          .
        </p>
      </div>

      {askInvite && <KidInvite onSent={(id, name) => setInvited({ id, first: name.split(" ")[0] })} />}
      {student && !student.joined && !kidHadProfile && resumeOn && (
        <Card className="border-dashed border-brand/50">
          <p className="font-semibold">Got {student.first}&apos;s resume?</p>
          <p className="mt-1 text-sm text-muted">
            Drop it in and their profile is half done before they ever sign in. They check it when they do. No resume? No problem; they&apos;ll do it themselves.
          </p>
          <div className="mt-3">
            <ResumeButton action={importStudentResume} extra={{ studentId: student.id }} sample={resumeSample} whose={student.first} />
          </div>
        </Card>
      )}

      <div>
        <h2 className="mb-3 font-display text-2xl font-bold tracking-tight">Your path, {first}</h2>
        <PathList steps={steps} />
        <p className="mt-2 text-xs text-muted">It lives on your Home page and checks itself off as you go.</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Link href="/" className="rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-brand-ink">
          Take me in →
        </Link>
        <Link href="/onboarding" className="rounded-lg border border-line bg-surface px-5 py-2.5 text-sm font-semibold">
          Go deeper (5 minutes)
        </Link>
      </div>
    </section>
  );
}

function KidInvite({ onSent }: { onSent: (id: string, name: string) => void }) {
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteMember, { status: "idle" });
  const [name, setName] = useState("");
  const sent = useRef(false);
  useEffect(() => {
    if (state.status === "sent" && state.userId && !sent.current) {
      sent.current = true;
      onSent(state.userId, name);
    }
  }, [state, name, onSent]);

  if (state.status === "sent") {
    return (
      <Card className="border-good/40 bg-good-soft/40">
        <p className="font-semibold text-good">Invite sent ✓</p>
        <p className="mt-1 text-sm text-muted">{state.message} The link works for 7 days. Tell them to check spam, because of course.</p>
        <DevLink href={state.devLink} />
      </Card>
    );
  }
  return (
    <Card>
      <p className="font-semibold">First, bring in your student</p>
      <p className="mt-1 text-sm text-muted">They build their own profile (a resume does most of it). They never see your money answers.</p>
      <form action={action} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
        <input type="hidden" name="role" value="student" />
        <div>
          <Label htmlFor="kid-name">Their name</Label>
          <Input id="kid-name" name="name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="kid-email">Their email</Label>
          <Input id="kid-email" name="email" type="email" required placeholder="the one they actually check" />
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send invite"}
        </Button>
      </form>
      {state.status === "error" && <p className="mt-2 text-sm text-danger">{state.message}</p>}
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// 3c. Students: bring in a parent (only when the family has none), then resume or by hand.

function InviteParent({ onNext }: { onNext: () => void }) {
  const [state, action, pending] = useActionState<InviteState, FormData>(inviteMember, { status: "idle" });
  return (
    <section>
      <StepHead
        eyebrow="Teamwork"
        title="Bring in a parent."
        lede="A parent or guardian handles the money side: budget, savings, the FAFSA. Privately: you won't see their numbers, and they'll see your schools. Fair trade."
      />
      <Card className="mt-6">
        {state.status === "sent" ? (
          <div>
            <p className="font-semibold text-good">Invite sent ✓</p>
            <p className="mt-1 text-sm text-muted">{state.message} It works for 7 days. A gentle reminder at dinner wouldn&apos;t hurt.</p>
            <DevLink href={state.devLink} />
          </div>
        ) : (
          <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
            <input type="hidden" name="role" value="parent" />
            <div>
              <Label htmlFor="parent-name">Their name</Label>
              <Input id="parent-name" name="name" required maxLength={80} placeholder="Mom, Dad, Aunt Rosa…" />
            </div>
            <div>
              <Label htmlFor="parent-email">Their email</Label>
              <Input id="parent-email" name="email" type="email" required />
            </div>
            <Button type="submit" disabled={pending}>
              {pending ? "Sending…" : "Send invite"}
            </Button>
          </form>
        )}
        {state.status === "error" && <p className="mt-2 text-sm text-danger">{state.message}</p>}
      </Card>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button type="button" onClick={onNext} variant={state.status === "sent" ? "primary" : "secondary"} className="min-w-40">
          {state.status === "sent" ? "Next →" : "Skip for now →"}
        </Button>
        {state.status !== "sent" && <span className="text-xs text-muted">You can invite them later from Family.</span>}
      </div>
    </section>
  );
}

function Routes({ first, resumeOn, resumeSample }: { first: string; resumeOn: boolean; resumeSample: boolean }) {
  const router = useRouter();
  return (
    <section>
      <StepHead
        eyebrow="To find your money, we need to know you"
        title={`Two ways to do this, ${first}.`}
        lede="Scholarships are picky. Some want a 3.8, some want robotics, one wants you to be left-handed (real). The more we know, the more we find."
      />
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col rounded-2xl border-2 border-brand bg-surface p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">The way to go · about a minute</p>
          <p className="mt-1 font-display font-soft text-2xl font-bold tracking-tight">Upload your resume</p>
          <p className="mt-2 flex-1 text-sm text-muted">A PDF or a photo works. We pull out your activities, awards and scores, then you check our work.</p>
          <div className="mt-4">
            {resumeOn ? (
              <ResumeButton action={importMyResume} sample={resumeSample} primary onDone={() => router.push("/onboarding?from=resume")} />
            ) : (
              <p className="text-sm text-muted">Resume reading isn&apos;t switched on yet. By hand works great.</p>
            )}
          </div>
        </div>
        <form action={finishWelcome} className="flex flex-col rounded-2xl border-2 border-line bg-surface p-5">
          <input type="hidden" name="to" value="onboarding" />
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">About 10 minutes</p>
          <p className="mt-1 font-display font-soft text-2xl font-bold tracking-tight">Fill it in by hand</p>
          <p className="mt-2 flex-1 text-sm text-muted">No resume? Totally normal at 17. By the end of this, you&apos;ll basically have one.</p>
          <Button type="submit" variant="secondary" className="mt-4 self-start">
            Start by hand →
          </Button>
        </form>
      </div>
      <form action={finishWelcome} className="mt-6 text-center">
        <input type="hidden" name="to" value="home" />
        <button type="submit" className="text-sm text-muted underline hover:text-ink">
          I&apos;ll do it later. Take me in.
        </button>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Shared pieces

function ResumeButton({
  action,
  extra,
  sample,
  primary,
  whose,
  onDone,
}: {
  action: (fd: FormData) => Promise<ResumeResult>;
  extra?: Record<string, string>;
  sample: boolean;
  primary?: boolean;
  whose?: string;
  onDone?: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"idle" | "reading" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  const [wasSample, setWasSample] = useState(false);

  async function pick(file: File) {
    setState("reading");
    setMsg("");
    const fd = new FormData();
    fd.set("resume", file);
    for (const [k, v] of Object.entries(extra ?? {})) fd.set(k, v);
    const res = await action(fd);
    if (!res.ok) {
      setState("error");
      setMsg(res.error);
      return;
    }
    const f = res.found;
    const bits = [f.activities && `${f.activities} activit${f.activities === 1 ? "y" : "ies"}`, f.honors && `${f.honors} honor${f.honors === 1 ? "" : "s"}`, f.scores && "scores"].filter(Boolean);
    setWasSample(res.sample);
    setState("done");
    setMsg(bits.length ? `Found ${bits.join(", ").replace(/, ([^,]*)$/, " and $1")}.` : "Read it, but didn't find much. The walkthrough will fill the gaps.");
    if (onDone) setTimeout(onDone, 1400);
  }

  return (
    <div className="space-y-2">
      <input ref={ref} type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
      {state !== "done" && (
        <Button type="button" variant={primary ? "primary" : "secondary"} onClick={() => ref.current?.click()} disabled={state === "reading"}>
          {state === "reading" ? "Reading it (not judging the font)…" : whose ? `Upload ${whose}'s resume` : "Upload resume"}
        </Button>
      )}
      {msg && <p className={`text-sm ${state === "error" ? "text-danger" : "text-good"}`}>{state === "done" ? `✓ ${msg} ${onDone ? "Taking you to check it…" : `${whose ?? "They"} will check it when they sign in.`}` : msg}</p>}
      {sample && (state === "done" ? wasSample : true) && (
        <p className="text-xs text-warn">Local dev, no API key: this fills in sample data, not what&apos;s in the file.</p>
      )}
    </div>
  );
}

function DevLink({ href }: { href?: string }) {
  if (!href) return null;
  return (
    <p className="mt-2 rounded-lg border border-dashed border-warn bg-warn-soft p-2 text-xs">
      <span className="font-semibold text-warn">Dev mode, no email sent:</span>{" "}
      <a href={href} className="break-all text-brand underline">
        their invite link
      </a>
    </p>
  );
}

function StepHead({ eyebrow, title, lede }: { eyebrow: string; title: ReactNode; lede?: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{eyebrow}</p>
      <h1 className="mt-2 font-display font-soft text-4xl font-bold leading-tight tracking-tight">{title}</h1>
      {lede && <p className="mt-2 text-muted">{lede}</p>}
    </div>
  );
}

