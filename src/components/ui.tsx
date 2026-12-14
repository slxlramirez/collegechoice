import type { ComponentProps, ReactNode } from "react";
import { LogoMark } from "./brand";

export function Card({ className = "", padded = true, ...props }: ComponentProps<"div"> & { padded?: boolean }) {
  return <div className={`rounded-2xl border border-line bg-surface ${padded ? "p-6" : ""} ${className}`} {...props} />;
}

export function Label({ className = "", ...props }: ComponentProps<"label">) {
  return <label className={`block text-sm font-medium text-ink mb-1.5 ${className}`} {...props} />;
}

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return (
    <input
      className={`w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-ink placeholder:text-muted/70 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 ${className}`}
      {...props}
    />
  );
}

export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return (
    <select
      className={`w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 ${className}`}
      {...props}
    />
  );
}

const buttonStyles = {
  primary: "bg-brand text-brand-ink hover:opacity-90",
  secondary: "border border-line bg-surface text-ink hover:bg-paper",
  ghost: "text-muted hover:text-ink",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof buttonStyles }) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition disabled:opacity-50 ${buttonStyles[variant]} ${className}`}
      {...props}
    />
  );
}

export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "accent" | "good" | "danger"; children: ReactNode }) {
  const tones = {
    neutral: "bg-paper text-muted border-line",
    accent: "bg-accent-soft text-accent border-transparent",
    good: "bg-good-soft text-good border-transparent",
    danger: "bg-danger-soft text-danger border-transparent",
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

/**
 * The wordmark: the mark, then "keep your kidneys" in soft Fraunces, always lowercase, with "kidneys" in the
 * theme's accent (Kidney Pink or Cobalt). Size it with a text-* class (default text-xl); `onDark` is for the
 * theme's brand tile (Plum or Graphite).
 */
export function Wordmark({ className = "text-xl", onDark = false }: { className?: string; onDark?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-[0.3em] font-display font-soft font-bold tracking-tight ${onDark ? "" : "text-ink"} ${className}`}
      style={onDark ? { color: "var(--logo-tile-cap)" } : undefined}
    >
      <LogoMark className="-my-[0.2em] h-[1.45em] w-[1.45em]" onDark={onDark} />
      <span className="whitespace-nowrap">
        keep your <span className={onDark ? "" : "text-accent"} style={onDark ? { color: "var(--logo-tile-kidney)" } : undefined}>kidneys</span>
      </span>
    </span>
  );
}
