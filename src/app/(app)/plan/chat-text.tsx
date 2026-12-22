import type { ReactNode } from "react";

// The guide's replies use a little markdown: paragraphs, "- " and "1. " lists, **bold** and links.
// Built as elements, never as HTML, so nothing in a reply can run.

const INLINE = /\*\*([^*]+)\*\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s)]+[^\s).,;:])/g;

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    const href = m[3] ?? m[4];
    out.push(
      href ? (
        <a key={m.index} href={href} target="_blank" rel="noopener noreferrer" className="break-words font-medium text-brand underline">
          {m[2] ?? new URL(href).hostname.replace(/^www\./, "")}
        </a>
      ) : (
        <strong key={m.index}>{m[1]}</strong>
      ),
    );
    at = m.index + m[0].length;
  }
  out.push(text.slice(at));
  return out;
}

export function ChatText({ text }: { text: string }) {
  const blocks: { list: "ul" | "ol" | null; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const bullet = /^[-*•]\s+(.*)/.exec(line);
    const number = /^\d+[.)]\s+(.*)/.exec(line);
    const list = bullet ? "ul" : number ? "ol" : null;
    const content = (bullet ?? number)?.[1] ?? line.replace(/^#{1,4}\s+/, "");
    const last = blocks.at(-1);
    if (!line) blocks.push({ list: null, lines: [] });
    else if (last && last.list === list && last.lines.length) last.lines.push(content);
    else blocks.push({ list, lines: [content] });
  }
  return (
    <div className="space-y-2.5 leading-relaxed">
      {blocks
        .filter((b) => b.lines.length)
        .map((b, i) => {
          if (!b.list) return <p key={i} className="whitespace-pre-line">{inline(b.lines.join("\n"))}</p>;
          const List = b.list;
          return (
            <List key={i} className={`${b.list === "ul" ? "list-disc" : "list-decimal"} space-y-1 pl-5`}>
              {b.lines.map((l, j) => (
                <li key={j}>{inline(l)}</li>
              ))}
            </List>
          );
        })}
    </div>
  );
}

/** What a reply changed in the plan. */
export function Saved({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul aria-label="Saved to the plan" className="space-y-1 rounded-xl bg-good-soft px-3.5 py-2.5 text-sm">
      {items.map((c, i) => (
        <li key={i} className="flex gap-2">
          <span aria-hidden className="font-bold text-good">
            ✓
          </span>
          <span>{c}</span>
        </li>
      ))}
    </ul>
  );
}
