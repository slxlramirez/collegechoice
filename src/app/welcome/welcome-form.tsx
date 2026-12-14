"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { COLOR_MODES, MODE_LABEL, THEMES, THEME_INFO, type ColorMode, type Theme } from "@/lib/appearance";
import { ThemePreview, applyAppearance } from "@/components/theme-preview";
import { Button, Card, Input, Label } from "@/components/ui";
import { saveWelcome, type WelcomeState } from "./actions";

const MODE_HINT: Record<ColorMode, string> = {
  system: "Light by day, dark at night, if your device does that.",
  light: "Always light.",
  dark: "Always dark. Easy on the eyes at 1 a.m. essay time.",
};

/**
 * First sign-in, in four steps: theme, light or dark, your name, then the walkthrough now or later.
 * Theme and mode apply to the page as soon as they're picked; everything saves with the name.
 */
export function WelcomeForm({
  isParent,
  householdName,
  intro,
  initialTheme,
  initialMode,
}: {
  isParent: boolean;
  householdName: string;
  intro: string;
  initialTheme: Theme;
  initialMode: ColorMode;
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [theme, setTheme] = useState(initialTheme);
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState("");
  const [state, action, pending] = useActionState<WelcomeState, FormData>(saveWelcome, {});

  function pick(t: Theme, m: ColorMode) {
    setTheme(t);
    setMode(m);
    applyAppearance(t, m);
  }

  if (state.done) return <WalkthroughChoice isParent={isParent} firstName={name.trim().split(" ")[0]} />;

  return (
    <div>
      <Steps at={step} />

      {step === 1 && (
        <section>
          <Heading title="Pick your look" lede={intro} />
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {THEMES.map((t) => (
              <label key={t} className="cursor-pointer text-left">
                <input type="radio" name="theme" value={t} checked={theme === t} onChange={() => pick(t, mode)} className="peer sr-only" />
                <ThemePreview theme={t} mode={mode} caption={THEME_INFO[t].name} />
                <p className="mt-2 text-sm">
                  <span className="font-semibold">{THEME_INFO[t].name}</span> <span className="text-muted">· {THEME_INFO[t].blurb}</span>
                </p>
              </label>
            ))}
          </div>
          <Nav next={() => setStep(2)} note="You can change this any time on Profile." />
        </section>
      )}

      {step === 2 && (
        <section>
          <Heading title="Light or dark?" lede={`${THEME_INFO[theme].name} comes both ways.`} />
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {COLOR_MODES.map((m) => (
              <label key={m} className="cursor-pointer text-left">
                <input type="radio" name="colorMode" value={m} checked={mode === m} onChange={() => pick(theme, m)} className="peer sr-only" />
                <ThemePreview theme={theme} mode={m} />
                <p className="mt-2 text-sm font-semibold">{MODE_LABEL[m]}</p>
                <p className="text-xs text-muted">{MODE_HINT[m]}</p>
              </label>
            ))}
          </div>
          <Nav back={() => setStep(1)} next={() => setStep(3)} />
        </section>
      )}

      {step === 3 && (
        <section>
          <Heading title="What should we call you?" lede={isParent ? "And what to call the family." : "Your first name is plenty."} />
          <Card className="mx-auto mt-6 max-w-sm">
            <form action={action} className="space-y-4 text-left">
              <input type="hidden" name="theme" value={theme} />
              <input type="hidden" name="colorMode" value={mode} />
              <div>
                <Label htmlFor="name">Your name</Label>
                <Input id="name" name="name" required autoFocus autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              {isParent && (
                <div>
                  <Label htmlFor="householdName">Family name</Label>
                  <Input
                    id="householdName"
                    name="householdName"
                    defaultValue={householdName === "Our family" ? "" : householdName}
                    placeholder="e.g. The Smith family"
                  />
                  <p className="mt-1 text-xs text-muted">Shown at the top of your shared workspace.</p>
                </div>
              )}
              {state.error && <p className="text-sm text-danger">{state.error}</p>}
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={() => setStep(2)}>
                  ← Back
                </Button>
                <Button type="submit" disabled={pending} className="flex-1">
                  {pending ? "Saving…" : "Continue"}
                </Button>
              </div>
            </form>
          </Card>
        </section>
      )}
    </div>
  );
}

function Steps({ at }: { at: 1 | 2 | 3 | 4 }) {
  return (
    <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-accent" aria-label={`Step ${at} of 4`}>
      Step {at} of 4
    </p>
  );
}

function Heading({ title, lede }: { title: string; lede: string }) {
  return (
    <>
      <h1 className="font-display font-soft text-4xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-muted">{lede}</p>
    </>
  );
}

function Nav({ back, next, note }: { back?: () => void; next: () => void; note?: string }) {
  return (
    <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
      {back && (
        <Button type="button" variant="ghost" onClick={back}>
          ← Back
        </Button>
      )}
      <Button type="button" onClick={next} className="min-w-40">
        Next →
      </Button>
      {note && <p className="w-full text-xs text-muted">{note}</p>}
    </div>
  );
}

/** Step 4: the personal walkthrough now, or skip it. Skipping leaves a to-do on the home page. */
function WalkthroughChoice({ isParent, firstName }: { isParent: boolean; firstName: string }) {
  const what = isParent
    ? {
        title: "Fill in the family profile",
        time: "About 5 minutes",
        why: "Budget, aid preference, savings and employers. It sharpens every scholarship match and the aid outlook. Students never see it.",
      }
    : {
        title: "Do your profile walkthrough",
        time: "About 10 minutes",
        why: "Grades, activities, what you're into. It's how we find scholarships that fit you specifically.",
      };
  return (
    <div>
      <Steps at={4} />
      <Heading title={`Nice to meet you${firstName ? `, ${firstName}` : ""}.`} lede="One more thing, and you can skip it." />
      <div className="mt-6 grid gap-4 text-left sm:grid-cols-2">
        <Link href="/onboarding" className="group rounded-2xl border-2 border-brand bg-surface p-5 transition hover:bg-brand-soft">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{what.time}</p>
          <p className="mt-1 font-display font-soft text-2xl font-bold tracking-tight">{what.title}</p>
          <p className="mt-2 text-sm text-muted">{what.why}</p>
          <p className="mt-4 inline-block rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-brand-ink">Start now →</p>
        </Link>
        <Link href="/" className="group rounded-2xl border-2 border-line bg-surface p-5 transition hover:border-muted">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Later is fine</p>
          <p className="mt-1 font-display font-soft text-2xl font-bold tracking-tight">Skip for now</p>
          <p className="mt-2 text-sm text-muted">
            Go straight to the app. It&apos;ll wait on your home page as a to-do, and you can start it any time from Profile.
          </p>
          <p className="mt-4 inline-block rounded-lg border border-line px-4 py-2 text-sm font-semibold">Take me in →</p>
        </Link>
      </div>
    </div>
  );
}
