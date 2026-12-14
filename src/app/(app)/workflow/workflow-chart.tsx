"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Badge } from "@/components/ui";
import { Eyebrow } from "@/components/brand";
import { CENTER, PHASES, PRINCIPLES, STATUS, STEPS, type Access, type Chip, type Status, type Step } from "./steps";

// The workflow as a flow chart. Capture (1-4) converges on the center, where alignment and AI
// recommendations (5-6) turn it into an answer, and the answer flows out as action (7-9).
// Every node links to `#step-<slug>`, which opens the detail drawer, so a step can be shared by URL
// and Back closes it (the same pattern as the aid outlook's school drawer).

const PREFIX = "#step-";
const INPUTS = STEPS.filter((s) => s.phase === "capture");
const HUB = STEPS.filter((s) => s.phase === "think");
const OUTPUTS = STEPS.filter((s) => s.phase === "act");
const SLUGS = new Set([...STEPS.map((s) => s.slug), CENTER.slug]);
const BY_N = new Map(STEPS.map((s) => [s.n, s]));

/** where n evenly spaced items sit along an axis, as fractions (their centers) */
const spread = (n: number) => Array.from({ length: n }, (_, i) => (i + 0.5) / n);

const FLOW_CSS = `
.wf-flow { stroke-dasharray: 4 5; animation: wf-flow 1.4s linear infinite; }
@keyframes wf-flow { to { stroke-dashoffset: -9; } }
@media (prefers-reduced-motion: reduce) { .wf-flow { animation: none; } }
`;

type Lit = number | "hub" | null;

export function WorkflowChart({ access }: { access: Record<Access, boolean> }) {
  const [slug, setSlug] = useState<string | null>(null);
  const [hover, setHover] = useState<Lit>(null);
  // Opened by clicking a link (a history entry was pushed), so closing should go Back.
  const pushed = useRef(false);

  useEffect(() => {
    const sync = (fromNav: boolean) => {
      const h = window.location.hash;
      const next = h.startsWith(PREFIX) && SLUGS.has(h.slice(PREFIX.length)) ? h.slice(PREFIX.length) : null;
      pushed.current = fromNav && next != null;
      setSlug(next);
    };
    sync(false);
    const onHash = () => sync(true);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const close = useCallback(() => {
    if (pushed.current) {
      window.history.back(); // hashchange closes it
    } else {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      setSlug(null);
    }
  }, []);

  // Moving between steps replaces the entry, so one Back still leaves the drawer.
  const go = useCallback((to: string) => {
    window.history.replaceState(null, "", PREFIX + to);
    setSlug(to);
  }, []);

  // What's lit: the hovered step, else the one open in the drawer. The center lights every line.
  const open = slug === CENTER.slug ? "hub" : (STEPS.find((s) => s.slug === slug)?.n ?? null);
  const lit = hover ?? open;
  const hubLit = lit === "hub" || HUB.some((s) => s.n === lit);
  const isLit = (n: number) => hubLit || lit === n;

  // Steps inside the hub leave hovering to the hub itself, which lights every line anyway.
  const node = (s: Step, opts: { chips?: string; fill?: boolean; stacked?: boolean } = {}) => (
    <StepNode
      key={s.n}
      step={s}
      lit={isLit(s.n)}
      fill={opts.fill}
      stacked={opts.stacked}
      chipsClass={opts.chips}
      onHover={s.phase === "think" ? () => {} : (on) => setHover(on ? s.n : null)}
    />
  );
  const hub = <Hub lit={hubLit} node={node} onHover={(on) => setHover(on ? "hub" : null)} />;

  return (
    <>
      <style>{FLOW_CSS}</style>

      {/* Wide: left to right, converging on the center and fanning back out. */}
      <div className="hidden lg:grid lg:grid-cols-[minmax(0,1fr)_72px_minmax(0,1.2fr)_72px_minmax(0,1fr)] lg:gap-y-3">
        <PhaseLabel phase="capture" n="1–4" />
        <span />
        <PhaseLabel phase="think" n="5–6" center />
        <span />
        <PhaseLabel phase="act" n="7–9" />

        <div className="grid grid-rows-4">
          {INPUTS.map((s) => (
            <div key={s.n} className="flex items-center py-1.5">
              {node(s, { fill: true })}
            </div>
          ))}
        </div>
        <Flow from={spread(INPUTS.length)} to={INPUTS.map(() => 0.5)} lit={INPUTS.map((s) => isLit(s.n))} />
        <div className="self-center">{hub}</div>
        <Flow from={OUTPUTS.map(() => 0.5)} to={spread(OUTPUTS.length)} lit={OUTPUTS.map((s) => isLit(s.n))} />
        <div className="grid grid-rows-3">
          {OUTPUTS.map((s) => (
            <div key={s.n} className="flex items-center py-1.5">
              {node(s)}
            </div>
          ))}
        </div>
      </div>

      {/* Narrow: top to bottom. */}
      <div className="lg:hidden">
        <PhaseLabel phase="capture" n="1–4" />
        <div className="mt-2 grid grid-cols-2">
          {INPUTS.map((s) => (
            <div key={s.n} className="p-1">
              {node(s, { fill: true })}
            </div>
          ))}
        </div>
        <Flow
          vertical
          className="h-10"
          from={spread(2)}
          to={[0.5, 0.5]}
          lit={[0, 1].map((col) => INPUTS.some((s, i) => i % 2 === col && isLit(s.n)))}
        />
        <div className="px-1">{hub}</div>
        <Flow vertical className="h-10" from={OUTPUTS.map(() => 0.5)} to={spread(OUTPUTS.length)} lit={OUTPUTS.map((s) => isLit(s.n))} />
        <div className="grid grid-cols-3">
          {OUTPUTS.map((s) => (
            <div key={s.n} className="p-1">
              {node(s, { chips: "hidden sm:flex", fill: true, stacked: true })}
            </div>
          ))}
        </div>
        <div className="mt-2">
          <PhaseLabel phase="act" n="7–9" />
        </div>
      </div>

      <Legend />

      <StepDrawer slug={slug} access={access} go={go} close={close} />
    </>
  );
}

function PhaseLabel({ phase, n, center = false }: { phase: keyof typeof PHASES; n: string; center?: boolean }) {
  const p = PHASES[phase];
  return (
    <div className={center ? "text-center" : ""}>
      <Eyebrow>
        {p.title} <span className="text-muted">· {n}</span>
      </Eyebrow>
      <p className="mt-0.5 text-xs text-muted">{p.tagline}</p>
    </div>
  );
}

function StepNumber({ n }: { n: number }) {
  return (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand font-display text-xs font-bold text-brand-ink">
      {n}
    </span>
  );
}

function StepNode({
  step,
  lit,
  fill = false,
  stacked = false,
  chipsClass = "flex",
  onHover,
}: {
  step: Step;
  lit: boolean;
  /** stretch to the row, so a row of nodes lines up */
  fill?: boolean;
  /** title under the number, for narrow nodes */
  stacked?: boolean;
  chipsClass?: string;
  onHover: (on: boolean) => void;
}) {
  return (
    <a
      href={`${PREFIX}${step.slug}`}
      aria-label={`Step ${step.n}, ${step.title}: ${STATUS[step.status].label}. Show details`}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
      className={`group block ${fill ? "h-full" : ""} w-full rounded-2xl border bg-surface p-3 text-left transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
        lit ? "border-accent shadow-sm" : "border-line"
      }`}
    >
      {stacked ? (
        <>
          <span className="flex items-center justify-between">
            <StepNumber n={step.n} />
            <StatusGlyph status={step.status} />
          </span>
          <span className="mt-1.5 block text-sm font-semibold leading-tight">{step.node}</span>
        </>
      ) : (
        <span className="flex items-start gap-2">
          <StepNumber n={step.n} />
          <span className="min-w-0 flex-1 pt-0.5 text-sm font-semibold leading-tight">{step.node}</span>
          <StatusGlyph status={step.status} className="mt-1" />
        </span>
      )}
      {step.chips.length > 0 && (
        <span className={`${chipsClass} mt-2 flex-wrap gap-1`}>
          {step.chips.map((c) => (
            <ChipTag key={c.label} chip={c} />
          ))}
        </span>
      )}
    </a>
  );
}

function Hub({ lit, node, onHover }: { lit: boolean; node: (s: Step) => ReactNode; onHover: (on: boolean) => void }) {
  return (
    <div
      className={`rounded-3xl border-2 bg-brand-soft p-4 transition sm:p-5 ${lit ? "border-accent" : "border-brand/25"}`}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      onFocus={() => onHover(true)}
      onBlur={() => onHover(false)}
    >
      <div className="text-center">
        <Eyebrow>Where it all meets</Eyebrow>
        <p className="mt-1 font-display font-soft text-3xl font-bold tracking-tight">{CENTER.title}</p>
        <p className="mt-1 text-sm text-muted">{CENTER.line}</p>
      </div>
      <div className="mt-4">
        {node(HUB[0])}
        <div aria-hidden className="flex justify-center py-1 text-muted">
          <svg width="12" height="16" viewBox="0 0 12 16" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M6 1v13M1.5 9.5 6 14l4.5-4.5" />
          </svg>
        </div>
        {node(HUB[1])}
      </div>
      <a href={`${PREFIX}${CENTER.slug}`} className="mt-3 block text-center text-xs font-semibold text-brand hover:underline">
        What holds it together →
      </a>
    </div>
  );
}

/** The lines between columns (or rows), measured so dashes and arrowheads stay true at any size. */
function Flow({ from, to, lit, vertical = false, className = "" }: { from: number[]; to: number[]; lit: boolean[]; vertical?: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [{ w, h }, setSize] = useState({ w: 0, h: 0 });
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const path = (f: number, t: number) => {
    if (vertical) {
      const [x0, x1] = [f * w, t * w];
      return `M ${x0} 2 C ${x0} ${h / 2}, ${x1} ${h / 2}, ${x1} ${h - 1}`;
    }
    const [y0, y1] = [f * h, t * h];
    return `M 2 ${y0} C ${w / 2} ${y0}, ${w / 2} ${y1}, ${w - 1} ${y1}`;
  };
  // unlit first, so the lit line draws on top where they meet
  const order = from.map((_, i) => i).sort((a, b) => Number(lit[a]) - Number(lit[b]));

  return (
    <div ref={ref} aria-hidden className={`relative ${className}`}>
      {w > 0 && h > 0 && (
        <svg width={w} height={h} className="absolute inset-0 overflow-visible">
          <defs>
            {(["dim", "lit"] as const).map((k) => (
              <marker key={k} id={`${id}-${k}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M0 0.5 L8 4 L0 7.5 z" fill={k === "lit" ? "var(--accent)" : "var(--muted)"} />
              </marker>
            ))}
          </defs>
          {order.map((i) => (
            <path
              key={i}
              d={path(from[i], to[i])}
              fill="none"
              stroke={lit[i] ? "var(--accent)" : "var(--muted)"}
              strokeOpacity={lit[i] ? 1 : 0.5}
              strokeWidth={lit[i] ? 2 : 1.25}
              strokeLinecap="round"
              className="wf-flow"
              markerEnd={`url(#${id}-${lit[i] ? "lit" : "dim"})`}
            />
          ))}
        </svg>
      )}
    </div>
  );
}

/** Built or not, by shape as well as color: full, half, empty. */
function StatusGlyph({ status, className = "" }: { status: Status; className?: string }) {
  const color = { live: "text-good", partial: "text-accent", idea: "text-muted" }[status];
  return (
    <span className={`inline-flex shrink-0 ${color} ${className}`} title={STATUS[status].label}>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
        <circle cx="6" cy="6" r="5" fill={status === "live" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" />
        {status === "partial" && <path d="M6 1a5 5 0 0 1 0 10z" fill="currentColor" />}
      </svg>
      <span className="sr-only">{STATUS[status].label}</span>
    </span>
  );
}

function ChipTag({ chip }: { chip: Chip }) {
  return (
    <span
      className={`rounded-md px-1.5 py-0.5 text-[11px] leading-tight ${
        chip.next ? "border border-dashed border-line text-muted" : "bg-paper text-ink/80"
      }`}
      title={chip.next ? "Coming next" : undefined}
    >
      {chip.label}
    </span>
  );
}

function Legend() {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-4 text-xs text-muted">
      {(Object.keys(STATUS) as Status[]).map((k) => (
        <span key={k} className="flex items-center gap-1.5">
          <StatusGlyph status={k} /> {STATUS[k].label}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <ChipTag chip={{ label: "Built" }} />
        <ChipTag chip={{ label: "Coming next", next: true }} />
      </span>
      <span className="sm:ml-auto">Pick any step for the details.</span>
    </div>
  );
}

/* ---------- the drawer ---------- */

function StepDrawer({ slug, access, go, close }: { slug: string | null; access: Record<Access, boolean>; go: (to: string) => void; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (slug && !d.open) d.showModal();
    if (!slug && d.open) d.close();
    document.documentElement.style.overflow = slug ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [slug]);

  const i = STEPS.findIndex((s) => s.slug === slug);
  const step = STEPS[i];
  const isCenter = slug === CENTER.slug;
  const prev = i > 0 ? STEPS[i - 1] : null;
  const next = i >= 0 && i < STEPS.length - 1 ? STEPS[i + 1] : null;

  return (
    <dialog
      ref={ref}
      aria-label={step ? `Step ${step.n}: ${step.title}` : CENTER.title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close(); // the backdrop
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" && prev) go(prev.slug);
        if (e.key === "ArrowRight" && next) go(next.slug);
      }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-xl bg-transparent p-0 text-ink outline-none backdrop:bg-ink/30 backdrop:backdrop-blur-[2px] open:translate-x-0 transition-transform duration-200 ease-out starting:open:translate-x-full"
    >
      {(step || isCenter) && (
        <div className="flex h-full flex-col border-l border-line bg-surface shadow-2xl">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">
              {step ? `Step ${step.n} of ${STEPS.length} · ${PHASES[step.phase].title}` : "The center"}
            </p>
            <div className="flex items-center gap-1">
              {step && (
                <>
                  <NavButton label={prev ? `Previous: ${prev.title}` : "Previous"} disabled={!prev} onClick={() => prev && go(prev.slug)}>
                    ‹
                  </NavButton>
                  <NavButton label={next ? `Next: ${next.title}` : "Next"} disabled={!next} onClick={() => next && go(next.slug)}>
                    ›
                  </NavButton>
                </>
              )}
              <NavButton label="Close" onClick={close} autoFocus>
                ✕
              </NavButton>
            </div>
          </div>
          <div key={slug} className="flex-1 overflow-y-auto overscroll-contain px-6 py-6">
            {step ? <StepDetail step={step} access={access} go={go} /> : <CenterDetail go={go} />}
          </div>
          {step && (
            <div className="grid grid-cols-2 gap-2 border-t border-line px-5 py-3 text-sm">
              <span>
                {prev && (
                  <button type="button" onClick={() => go(prev.slug)} className="max-w-full truncate text-left text-muted hover:text-brand">
                    ← {prev.n}. {prev.node}
                  </button>
                )}
              </span>
              <span className="text-right">
                {next && (
                  <button type="button" onClick={() => go(next.slug)} className="max-w-full truncate text-right text-muted hover:text-brand">
                    {next.n}. {next.node} →
                  </button>
                )}
              </span>
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}

function StepDetail({ step, access, go }: { step: Step; access: Record<Access, boolean>; go: (to: string) => void }) {
  const status = STATUS[step.status];
  const fedBy = STEPS.filter((s) => s.feeds.includes(step.n));
  const links = step.links.filter((l) => access[l.access ?? "all"]);

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand font-display text-xl font-bold text-brand-ink">
            {step.n}
          </span>
          <div>
            <h2 className="font-display font-soft text-3xl font-bold leading-tight tracking-tight">{step.title}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
              <Badge tone={status.tone}>{status.label}</Badge>
              {step.who}
            </p>
          </div>
        </div>
        <p className="mt-4 text-base">{step.why}</p>
      </div>

      {step.lenses && (
        <div className="grid gap-2 sm:grid-cols-2">
          {step.lenses.map((l) => (
            <div key={l.name} className={`rounded-xl p-3 ${l.next ? "border border-dashed border-line" : "border border-line bg-paper"}`}>
              <p className="flex items-center justify-between gap-2 text-sm font-semibold">
                {l.name} fit
                {l.next && <span className="text-[11px] font-medium text-muted">Next</span>}
              </p>
              <p className="mt-0.5 text-sm text-muted">{l.body}</p>
            </div>
          ))}
        </div>
      )}

      {step.note && (
        <p className="rounded-xl border border-line bg-paper p-3 text-sm text-muted">
          <span className="font-semibold text-ink">{step.note.lead}</span> {step.note.body}
        </p>
      )}

      <DetailList title="In the app today" tone="text-good" mark="✓" items={step.today} />
      {step.next.length > 0 && <DetailList title="Next" tone="text-accent" mark="○" items={step.next} />}

      {(fedBy.length > 0 || step.feeds.length > 0) && (
        <div className="space-y-2 rounded-xl border border-line p-4 text-sm">
          {fedBy.length > 0 && <StepChips label="Fed by" steps={fedBy} go={go} />}
          {step.feeds.length > 0 && <StepChips label="Feeds" steps={step.feeds.map((n) => BY_N.get(n)!)} go={go} />}
        </div>
      )}

      {links.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-brand-ink hover:opacity-90">
              Open {l.label} →
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function CenterDetail({ go }: { go: (to: string) => void }) {
  return (
    <div className="space-y-6">
      <div>
        <Eyebrow>Where it all meets</Eyebrow>
        <h2 className="mt-1 font-display font-soft text-4xl font-bold tracking-tight">{CENTER.title}</h2>
        <p className="mt-1 text-muted">{CENTER.line}</p>
        <p className="mt-4">{CENTER.why}</p>
      </div>
      <div>
        <Eyebrow className="text-muted">What holds it together</Eyebrow>
        <div className="mt-2 space-y-2">
          {PRINCIPLES.map((p) => (
            <div key={p.title} className="rounded-xl border border-line bg-paper p-3">
              <p className="text-sm font-semibold">{p.title}</p>
              <p className="mt-0.5 text-sm text-muted">{p.body}</p>
            </div>
          ))}
        </div>
      </div>
      <button type="button" onClick={() => go(STEPS[0].slug)} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-brand-ink hover:opacity-90">
        Start at step 1 →
      </button>
    </div>
  );
}

function DetailList({ title, tone, mark, items }: { title: string; tone: string; mark: string; items: string[] }) {
  return (
    <div>
      <Eyebrow className={tone}>{title}</Eyebrow>
      <ul className="mt-2 space-y-2 text-sm">
        {items.map((t) => (
          <li key={t} className="flex gap-2">
            <span aria-hidden className={tone}>
              {mark}
            </span>
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StepChips({ label, steps, go }: { label: string; steps: Step[]; go: (to: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-14 text-muted">{label}</span>
      {steps.map((s) => (
        <button
          key={s.n}
          type="button"
          onClick={() => go(s.slug)}
          className="rounded-full border border-line bg-paper px-2.5 py-0.5 text-xs font-medium hover:border-brand"
        >
          {s.n} · {s.node}
        </button>
      ))}
    </div>
  );
}

function NavButton({ label, children, ...props }: { label: string; children: ReactNode } & ComponentProps<"button">) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="flex h-8 w-8 items-center justify-center rounded-lg text-lg leading-none text-muted transition hover:bg-paper hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent"
      {...props}
    >
      {children}
    </button>
  );
}
