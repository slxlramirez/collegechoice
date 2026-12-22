// Shared by the server and the chat window: no server imports.

/** The guide ends a reply with "Choices: A | B | C" when tapping an answer beats typing it. */
const CHOICES = /\n*^Choices:[ \t]*(.*)$\s*$/m;

/** A reply split into what to read and what to tap. While it streams, a half-written choices line stays hidden. */
export function splitChoices(text: string): { body: string; choices: string[] } {
  const m = CHOICES.exec(text);
  if (m) {
    const choices = m[1].split("|").map((c) => c.trim()).filter(Boolean).slice(0, 5);
    return { body: text.slice(0, m.index).trimEnd(), choices };
  }
  return { body: text.replace(/\n+C(?:h(?:o(?:i(?:c(?:es?)?)?)?)?)?$/, "").trimEnd(), choices: [] };
}

/** What the server streams to the chat window, one JSON object per line. */
export type ChatEvent =
  | { t: "chat"; id: string }
  | { t: "text"; d: string }
  | { t: "working"; label: string }
  | { t: "changes"; items: string[] }
  | { t: "done" }
  | { t: "error"; message: string }
  | { t: "ping" };

export const MAX_MESSAGE = 4000;
