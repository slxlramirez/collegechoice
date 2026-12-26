import { gapsIn } from "./appeal-letter-schema";

// Packets (/aid/special-circumstances/packets): plain values and rules both the server and the editor use.

/** A document in a packet, and which of its pages go ("" = all of them). */
export type PacketDoc = { fileId: string; pages: string };
export type PacketKind = "school" | "scholarship" | "other";
export type LetterKind = "school" | "scholarship";
export const letterKind = (k: PacketKind): LetterKind => (k === "school" ? "school" : "scholarship");

/** What packets can hold: anything that can be merged into one PDF. */
export const PACKET_TYPES = ["application/pdf", "image/png", "image/jpeg"] as const;

/** Documents that say something about someone's health. A scholarship rarely needs one. */
export const HEALTH_DOCS: readonly string[] = ["physician_letter", "disability", "visit_summaries", "medical_costs", "medical_tally", "hsa_statements", "plan_summary", "premium_records"];

export const MAX_BODY = 12000;

/** "1-2, 5" as zero-based page numbers, in order and once each; null when it doesn't make sense for a file this long. */
export function parsePages(spec: string, total: number): number[] | null {
  const text = spec.trim();
  if (!text) return Array.from({ length: total }, (_, i) => i);
  const out: number[] = [];
  for (const part of text.split(",")) {
    const m = /^\s*(\d{1,4})(?:\s*[-–]\s*(\d{1,4}))?\s*$/.exec(part);
    if (!m) return null;
    const from = Number(m[1]);
    const to = m[2] ? Number(m[2]) : from;
    if (from < 1 || to < from || to > total) return null;
    for (let i = from; i <= to; i++) if (!out.includes(i - 1)) out.push(i - 1);
  }
  return out;
}

/** Puts the reader's name where the letter says {name}. */
export const fillName = (text: string, name: string) => text.replace(/\{name\}/gi, name);

export const splitParagraphs = (text: string) =>
  text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

/** What the family still has to fill in: [[gaps]], and the [single-bracket] kind people type themselves. */
export function openBlanks(text: string): string[] {
  const singles = [...text.replace(/\[\[[^\]]*\]\]/g, "").matchAll(/\[([^\][]{1,80})\]/g)].map((m) => m[1].trim());
  return [...gapsIn(text), ...singles];
}
