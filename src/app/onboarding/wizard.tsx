"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import {
  ACTIVITY_TYPES,
  CITIZENSHIPS,
  CITIZENSHIP_LABEL,
  ETHNICITIES,
  ETHNICITY_LABEL,
  QUIRKS,
  QUIRK_LABEL,
  GENDERS,
  GENDER_LABEL,
  HONOR_LEVELS,
  PRIORITIES,
  type Activity,
  type CoachRead,
  type Honor,
  type StudentProfileData,
} from "@/lib/profile-schema";
import { Button, Input, Label, Select } from "@/components/ui";
import { StudentLoanFields } from "@/components/student-loan-fields";
import { finishOnboarding, readResume, saveStep } from "./actions";

type Data = StudentProfileData;
type StepKey = "basics" | "numbers" | "activities" | "honors" | "goals" | "wants" | "loans" | "unlockers";

const STEPS: { key: StepKey; emoji: string; title: string; blurb: string }[] = [
  { key: "basics", emoji: "👋", title: "The basics", blurb: "Thirty seconds. This is how scholarships find you by place." },
  { key: "numbers", emoji: "📈", title: "The numbers", blurb: "Rough is fine. Skip anything you don't know offhand." },
  { key: "activities", emoji: "🛠️", title: "What you do", blurb: "Clubs, sports, robotics, jobs, volunteering, anything you put real time into." },
  { key: "honors", emoji: "🏆", title: "Brag a little", blurb: "Awards, recognitions, competitions. Small ones count." },
  { key: "goals", emoji: "🚀", title: "Where you're headed", blurb: "No wrong answers. This is what essays and interviews are made of." },
  { key: "wants", emoji: "🎯", title: "What you want in a college", blurb: "Pick everything that matters. We'll weigh the schools against it." },
  { key: "loans", emoji: "🧾", title: "Your student loan", blurb: "Optional. A federal loan in your name closes part of the gap; you pay it back after you graduate." },
  { key: "unlockers", emoji: "🔓", title: "Scholarship unlockers", blurb: "All optional. Lots of scholarships are only for certain students; each answer here can open a door." },
];

const area =
  "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-ink placeholder:text-muted/70 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <Label>
        {label} {hint && <span className="font-normal text-muted">{hint}</span>}
      </Label>
      {children}
    </div>
  );
}

export function Wizard({ initial, stepsDone, firstName, aiOn, fromResume = false }: { initial: Data; stepsDone: string[]; firstName: string; aiOn: boolean; fromResume?: boolean }) {
  const [data, setData] = useState<Data>(initial);
  const firstOpen = STEPS.findIndex((s) => !stepsDone.includes(s.key));
  const [i, setI] = useState(firstOpen === -1 ? 0 : firstOpen);
  const [done, setDone] = useState<{ read: CoachRead | null; error?: string } | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const step = STEPS[i];

  const set = <K extends keyof Data>(k: K, v: Data[K]) => setData((d) => ({ ...d, [k]: v }));
  const txt = (k: keyof Data) => ({
    value: (data[k] as string | number | undefined) ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => set(k, e.target.value as never),
  });

  function fieldsFor(key: StepKey): Partial<Data> {
    const pick = (...ks: (keyof Data)[]) => Object.fromEntries(ks.map((k) => [k, data[k]])) as Partial<Data>;
    switch (key) {
      case "basics": return pick("preferredName", "gender", "highSchool", "city", "county", "gradYear");
      case "numbers": return pick("gpaUnweighted", "gpaWeighted", "classRank", "sat", "act", "psat", "nationalMerit", "apCourses", "dualCredit");
      case "activities": return { activities: (data.activities ?? []).filter((a) => a.name.trim()) };
      case "honors": return { honors: (data.honors ?? []).filter((h) => h.name.trim()) };
      case "goals": return pick("majors", "careerGoal", "whyMajor", "dream", "threeWords", "somethingBuilt");
      case "wants": return pick("priorities");
      case "loans": return { studentLoan: data.studentLoan ?? "off", studentLoanPerYear: data.studentLoan === "custom" ? (String(data.studentLoanPerYear ?? "").replace(/[$,\s]/g, "") as never) : undefined };
      case "unlockers": return pick("ethnicity", "heritage", "languages", "citizenship", "firstGen", "militaryFamily", "disability", "fosterCare", "scouting", "faith", "quirks", "otherAffiliations");
    }
  }

  function next() {
    setError("");
    start(async () => {
      const clean = Object.fromEntries(Object.entries(fieldsFor(step.key)).filter(([, v]) => v !== "" && v !== undefined));
      const res = await saveStep(step.key, clean);
      if (!res.ok) return setError(res.error ?? "Something's off with that step.");
      if (i < STEPS.length - 1) setI(i + 1);
      else setDone(await finishOnboarding());
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  if (done) return <Finished firstName={data.preferredName || firstName} result={done} aiOn={aiOn} />;

  return (
    <div className="space-y-6">
      {/* progress */}
      <div>
        <div className="flex items-center justify-between text-xs text-muted">
          <span>
            Step {i + 1} of {STEPS.length}
          </span>
          <span>{Math.round((i / STEPS.length) * 100)}% done</span>
        </div>
        <div className="mt-2 flex gap-1.5">
          {STEPS.map((s, n) => (
            <button
              key={s.key}
              type="button"
              onClick={() => setI(n)}
              aria-label={s.title}
              className={`h-2 flex-1 rounded-full transition ${n < i || stepsDone.includes(s.key) ? "bg-good" : n === i ? "bg-brand" : "bg-line"}`}
            />
          ))}
        </div>
      </div>

      {fromResume && i === 0 && (
        <p className="rounded-xl bg-good-soft px-4 py-3 text-sm text-good">
          <strong>We filled in what your resume says.</strong> Click through and fix anything we got wrong; the steps your resume couldn&apos;t answer are
          quick.
        </p>
      )}

      <div>
        <p className="text-4xl">{step.emoji}</p>
        <h1 className="mt-2 font-display text-4xl font-bold leading-tight tracking-tight">{i === 0 ? `Hey ${firstName}! ${step.title}` : step.title}</h1>
        <p className="mt-1 text-muted">{step.blurb}</p>
      </div>

      <div className="space-y-4 rounded-2xl border border-line bg-surface p-6">
        {step.key === "basics" && (
          <>
            <ResumeDrop aiOn={aiOn} onFields={(f) => setData((d) => mergeEmpty(d, f))} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="What should we call you?"><Input {...txt("preferredName")} maxLength={60} placeholder={firstName} /></Field>
              <Field label="Graduating"><Input {...txt("gradYear")} inputMode="numeric" placeholder="2027" /></Field>
              <Field label="Gender" hint="(some scholarships are only for women, or only for men)">
                <Select {...txt("gender")}>
                  <option value="">Pick one</option>
                  {GENDERS.map((g) => (
                    <option key={g} value={g}>{GENDER_LABEL[g]}</option>
                  ))}
                </Select>
              </Field>
              <Field label="High school"><Input {...txt("highSchool")} maxLength={120} /></Field>
              <Field label="City"><Input {...txt("city")} maxLength={80} placeholder="San Antonio" /></Field>
              <Field label="County" hint="(lots of local scholarships go by county)"><Input {...txt("county")} maxLength={80} placeholder="Bexar" /></Field>
            </div>
          </>
        )}

        {step.key === "numbers" && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="GPA, unweighted"><Input {...txt("gpaUnweighted")} inputMode="decimal" placeholder="3.9" /></Field>
            <Field label="GPA, weighted"><Input {...txt("gpaWeighted")} inputMode="decimal" placeholder="4.5" /></Field>
            <Field label="Class rank" hint="(e.g. 12 of 540, or top 5%)"><Input {...txt("classRank")} maxLength={40} /></Field>
            <Field label="National Merit">
              <Select {...txt("nationalMerit")}>
                <option value="">Pick one</option>
                <option value="none">No / didn&apos;t qualify</option>
                <option value="commended">Commended</option>
                <option value="semifinalist">Semifinalist</option>
                <option value="finalist">Finalist</option>
                <option value="unknown">Not sure</option>
              </Select>
            </Field>
            <Field label="SAT" hint="(best)"><Input {...txt("sat")} inputMode="numeric" /></Field>
            <Field label="ACT" hint="(best)"><Input {...txt("act")} inputMode="numeric" /></Field>
            <Field label="PSAT/NMSQT"><Input {...txt("psat")} inputMode="numeric" /></Field>
            <div className="sm:col-span-2">
              <Field label="AP / IB courses" hint="(list them, with scores if you have them)">
                <textarea {...txt("apCourses")} rows={2} maxLength={600} className={area} placeholder="AP Calc BC (5), AP Physics C, AP Chem…" />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Dual credit"><Input {...txt("dualCredit")} maxLength={300} placeholder="e.g. 18 hours through UTSA" /></Field>
            </div>
          </div>
        )}

        {step.key === "activities" && (
          <ListEditor<Activity>
            items={data.activities ?? []}
            onChange={(v) => set("activities", v)}
            blank={{ name: "", type: "Other" }}
            addLabel="+ Add an activity"
            render={(a, upd) => (
              <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
                <Input value={a.name} onChange={(e) => upd({ name: e.target.value })} placeholder="FIRST Robotics Team 1234" maxLength={120} aria-label="Activity" />
                <Select value={a.type} onChange={(e) => upd({ type: e.target.value as Activity["type"] })} aria-label="Type">
                  {ACTIVITY_TYPES.map((t) => <option key={t}>{t}</option>)}
                </Select>
                <Input value={a.role ?? ""} onChange={(e) => upd({ role: e.target.value })} placeholder="Role (captain, lead programmer…)" maxLength={120} aria-label="Role" />
                <div className="grid grid-cols-2 gap-2">
                  <Input value={a.grades ?? ""} onChange={(e) => upd({ grades: e.target.value })} placeholder="Grades 9-12" maxLength={40} aria-label="Grades" />
                  <Input value={a.hoursPerWeek ?? ""} onChange={(e) => upd({ hoursPerWeek: e.target.value === "" ? undefined : Number(e.target.value) })} inputMode="numeric" placeholder="Hrs/wk" aria-label="Hours per week" />
                </div>
                <Input className="sm:col-span-2" value={a.impact ?? ""} onChange={(e) => upd({ impact: e.target.value })} placeholder="One line: what you did or what happened (built the drivetrain, made state…)" maxLength={400} aria-label="Impact" />
              </div>
            )}
          />
        )}

        {step.key === "honors" && (
          <ListEditor<Honor>
            items={data.honors ?? []}
            onChange={(v) => set("honors", v)}
            blank={{ name: "", level: "School" }}
            addLabel="+ Add an honor"
            render={(h, upd) => (
              <div className="grid gap-3 sm:grid-cols-[1fr_10rem_6rem]">
                <Input value={h.name} onChange={(e) => upd({ name: e.target.value })} placeholder="AP Scholar with Distinction" maxLength={160} aria-label="Honor" />
                <Select value={h.level} onChange={(e) => upd({ level: e.target.value as Honor["level"] })} aria-label="Level">
                  {HONOR_LEVELS.map((l) => <option key={l}>{l}</option>)}
                </Select>
                <Input value={h.year ?? ""} onChange={(e) => upd({ year: e.target.value })} placeholder="2026" maxLength={20} aria-label="Year" />
              </div>
            )}
          />
        )}

        {step.key === "goals" && (
          <div className="space-y-4">
            <Field label="Majors you're thinking about"><Input {...txt("majors")} maxLength={200} placeholder="Mechanical engineering, maybe aerospace" /></Field>
            <Field label="What do you want to do after college?"><textarea {...txt("careerGoal")} rows={2} maxLength={1000} className={area} /></Field>
            <Field label="Why that? What got you hooked?"><textarea {...txt("whyMajor")} rows={3} maxLength={1500} className={area} /></Field>
            <Field label="Something you built, fixed or figured out that you're proud of"><textarea {...txt("somethingBuilt")} rows={3} maxLength={1000} className={area} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Three words your friends would use"><Input {...txt("threeWords")} maxLength={120} placeholder="curious, stubborn, funny" /></Field>
              <Field label="Ten years from now, you're…"><Input {...txt("dream")} maxLength={1000} placeholder="designing rockets, running my own shop…" /></Field>
            </div>
          </div>
        )}

        {step.key === "wants" && (
          <div className="flex flex-wrap gap-2">
            {PRIORITIES.map((p) => {
              const on = (data.priorities ?? []).includes(p);
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => set("priorities", on ? (data.priorities ?? []).filter((x) => x !== p) : [...(data.priorities ?? []), p])}
                  className={`rounded-full border px-3.5 py-1.5 text-sm transition ${on ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface hover:border-brand/60"}`}
                >
                  {on ? "✓ " : ""}{p}
                </button>
              );
            })}
          </div>
        )}

        {step.key === "loans" && (
          <StudentLoanFields
            mode={data.studentLoan ?? "off"}
            perYear={data.studentLoanPerYear != null ? String(data.studentLoanPerYear) : ""}
            onMode={(m) => set("studentLoan", m)}
            onPerYear={(v) => set("studentLoanPerYear", v as never)}
            whose="your"
          />
        )}

        {step.key === "unlockers" && (
          <div className="space-y-6">
            <p className="rounded-xl bg-paper px-4 py-3 text-sm text-muted">
              Skip anything you like. Your parents can see your profile; nobody outside your family ever does, and these answers are only used to
              match scholarships.
            </p>

            <Group title="Who you are">
              <Field label="Race and ethnicity" hint="(pick all that apply)">
                <Chips
                  options={ETHNICITIES.map((e) => [e, ETHNICITY_LABEL[e]])}
                  value={data.ethnicity ?? []}
                  onChange={(v) => set("ethnicity", v as Data["ethnicity"])}
                  exclusive="skip"
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Heritage, more specifically" hint="(optional)">
                  <Input {...txt("heritage")} maxLength={200} placeholder="Mexican American, Vietnamese, Cherokee Nation…" />
                </Field>
                <Field label="Languages you speak"><Input {...txt("languages")} maxLength={200} placeholder="English, Spanish" /></Field>
              </div>
            </Group>

            <Group title="Your story">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="First in your family to go to college?" hint="(neither parent has a 4-year degree)">
                  <YesNoSkip value={data.firstGen} onChange={(v) => set("firstGen", v)} />
                </Field>
                <Field label="Military family?" hint="(a parent served or serves)">
                  <YesNoSkip value={data.militaryFamily} onChange={(v) => set("militaryFamily", v)} />
                </Field>
                <Field label="Citizenship" hint="(decides which aid forms apply)">
                  <Select {...txt("citizenship")}>
                    <option value="">Pick one</option>
                    {CITIZENSHIPS.map((c) => (
                      <option key={c} value={c}>{CITIZENSHIP_LABEL[c]}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="A disability, chronic illness or learning difference?" hint="(ADHD, dyslexia, diabetes, hearing loss…)">
                  <YesNoSkip value={data.disability} onChange={(v) => set("disability", v)} />
                </Field>
                <Field label="Ever in foster care, or adopted from it?" hint="(opens dedicated aid)">
                  <YesNoSkip value={data.fosterCare} onChange={(v) => set("fosterCare", v)} />
                </Field>
              </div>
            </Group>

            <Group title="What you're part of">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Scouting">
                  <Select {...txt("scouting")}>
                    <option value="">Pick one</option>
                    <option value="none">No</option>
                    <option>Eagle Scout</option>
                    <option>Girl Scout Gold Award</option>
                    <option>Other scouting</option>
                  </Select>
                </Field>
                <Field label="Faith community" hint="(many churches give scholarships)"><Input {...txt("faith")} maxLength={200} /></Field>
              </div>
              <Field label="Anything else that might unlock money?" hint="(clubs, a parent's employer or union, 4-H, rodeo, a cause you've worked for…)">
                <textarea {...txt("otherAffiliations")} rows={2} maxLength={1000} className={area} />
              </Field>
            </Group>

            <Group title="Weird, but real" blurb="Every one of these has had a scholarship. We're not kidding.">
              <Chips options={QUIRKS.map((q) => [q, QUIRK_LABEL[q]])} value={data.quirks ?? []} onChange={(v) => set("quirks", v as Data["quirks"])} />
            </Group>
          </div>
        )}
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        {i > 0 && (
          <Button type="button" variant="secondary" onClick={() => setI(i - 1)} disabled={pending}>
            ← Back
          </Button>
        )}
        <Button type="button" onClick={next} disabled={pending}>
          {pending ? (i === STEPS.length - 1 ? "Reading your profile…" : "Saving…") : i === STEPS.length - 1 ? "Finish 🎉" : "Next →"}
        </Button>
        <span className="text-xs text-muted">Saves as you go. You can change anything later on your profile.</span>
      </div>
    </div>
  );
}

function Group({ title, blurb, children }: { title: string; blurb?: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-1 font-display text-lg font-bold tracking-tight">{title}</legend>
      {blurb && <p className="-mt-3 text-sm text-muted">{blurb}</p>}
      {children}
    </fieldset>
  );
}

/** Pick-any chips. `exclusive` (e.g. "Prefer not to say") clears the others, and they clear it. */
function Chips({ options, value, onChange, exclusive }: { options: [string, string][]; value: string[]; onChange: (v: string[]) => void; exclusive?: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([v, label]) => {
        const on = value.includes(v);
        const toggle = () => {
          if (on) return onChange(value.filter((x) => x !== v));
          if (v === exclusive) return onChange([v]);
          onChange([...value.filter((x) => x !== exclusive), v]);
        };
        return (
          <button
            key={v}
            type="button"
            aria-pressed={on}
            onClick={toggle}
            className={`rounded-full border px-3.5 py-1.5 text-sm transition ${on ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface hover:border-brand/60"}`}
          >
            {on ? "✓ " : ""}
            {label}
          </button>
        );
      })}
    </div>
  );
}

function YesNoSkip({ value, onChange }: { value: "yes" | "no" | "skip" | undefined; onChange: (v: "yes" | "no" | "skip" | undefined) => void }) {
  return (
    <div className="flex gap-1.5">
      {(["yes", "no", "skip"] as const).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={value === v}
          onClick={() => onChange(value === v ? undefined : v)}
          className={`rounded-full border px-3.5 py-1.5 text-sm transition ${value === v ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface text-muted hover:text-ink"}`}
        >
          {v === "yes" ? "Yes" : v === "no" ? "No" : "Rather not say"}
        </button>
      ))}
    </div>
  );
}

function mergeEmpty(d: Data, f: Partial<Data>): Data {
  const out: Data = { ...d };
  for (const [k, v] of Object.entries(f) as [keyof Data, unknown][]) {
    const cur = out[k];
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) {
      if (!Array.isArray(cur) || !cur.length) (out as Record<string, unknown>)[k] = v;
    } else if (cur === undefined || cur === "") {
      (out as Record<string, unknown>)[k] = v;
    }
  }
  return out;
}

function ResumeDrop({ aiOn, onFields }: { aiOn: boolean; onFields: (f: Partial<Data>) => void }) {
  const [state, setState] = useState<"idle" | "reading" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  if (!aiOn) return null;
  async function pick(file: File) {
    setState("reading");
    const fd = new FormData();
    fd.set("resume", file);
    const res = await readResume(fd);
    if (!res.ok) {
      setState("error");
      setMsg(res.error);
      return;
    }
    onFields(res.fields);
    const n = (res.fields.activities?.length ?? 0) + (res.fields.honors?.length ?? 0);
    setState("done");
    setMsg(`Filled in what I could${n ? `: ${n} activities and honors` : ""}. Check each step as you go.`);
  }
  return (
    <div className="rounded-xl border border-dashed border-brand/50 bg-paper p-4 text-sm">
      <p className="font-medium">⚡ Shortcut: got a resume?</p>
      <p className="mt-0.5 text-muted">Drop in a PDF and I&apos;ll fill in your activities, honors and scores. You can fix anything after.</p>
      <input ref={ref} type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
      <div className="mt-3 flex items-center gap-3">
        <Button type="button" variant="secondary" onClick={() => ref.current?.click()} disabled={state === "reading"}>
          {state === "reading" ? "Reading it…" : "Upload resume"}
        </Button>
        {msg && <span className={state === "error" ? "text-danger" : "text-good"}>{msg}</span>}
      </div>
    </div>
  );
}

function ListEditor<T extends { name: string }>({
  items,
  onChange,
  blank,
  render,
  addLabel,
}: {
  items: T[];
  onChange: (v: T[]) => void;
  blank: T;
  render: (item: T, update: (patch: Partial<T>) => void) => React.ReactNode;
  addLabel: string;
}) {
  const list = items.length ? items : [blank];
  return (
    <div className="space-y-4">
      {list.map((it, n) => (
        <div key={n} className="rounded-xl border border-line p-4">
          {render(it, (patch) => onChange(list.map((x, m) => (m === n ? { ...x, ...patch } : x))))}
          {list.length > 1 && (
            <button type="button" onClick={() => onChange(list.filter((_, m) => m !== n))} className="mt-2 text-xs text-muted hover:text-danger">
              Remove
            </button>
          )}
        </div>
      ))}
      {list.length < 20 && (
        <button type="button" onClick={() => onChange([...list, { ...blank }])} className="text-sm font-medium text-brand hover:underline">
          {addLabel}
        </button>
      )}
    </div>
  );
}

function Finished({ firstName, result, aiOn }: { firstName: string; result: { read: CoachRead | null; error?: string }; aiOn: boolean }) {
  const r = result.read;
  return (
    <div className="space-y-6">
      <div className="text-center">
        <p className="text-5xl">🎉</p>
        <h1 className="mt-3 font-display text-4xl font-bold leading-tight tracking-tight">Nice work, {firstName}.</h1>
        <p className="mt-1 text-muted">Your profile is in. Here&apos;s what it says about you.</p>
      </div>
      {r ? (
        <div className="space-y-4 rounded-2xl border border-line bg-surface p-6">
          <p className="font-display text-2xl font-bold leading-snug tracking-tight">{r.headline}</p>
          <Block title="💪 What stands out" items={r.strengths} />
          <Block title="🧵 Your story" items={r.storyThemes} />
          <Block title="💰 Where to hunt for scholarships" items={r.scholarshipAngles} />
          <Block title="🤔 A few more questions (answer them on your profile)" items={r.followUps} />
        </div>
      ) : (
        <p className="text-center text-sm text-muted">
          {aiOn ? result.error ?? "The read didn't come through; try again from your profile." : "Your coach's read will show up on your profile."}
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/scholarships" className="rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-brand-ink">
          See your scholarship matches →
        </Link>
        <Link href="/profile" className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">
          View your profile
        </Link>
      </div>
    </div>
  );
}

function Block({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="text-sm font-semibold">{title}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-muted">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  );
}
