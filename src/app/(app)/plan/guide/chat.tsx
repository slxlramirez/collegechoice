"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { MAX_MESSAGE, splitChoices, type ChatEvent } from "@/lib/plan-chat-format";
import { finishChat } from "../actions";
import { ChatText, Saved } from "../chat-text";

type Msg = { role: "user" | "assistant"; text: string; changes: string[] };

/** The conversation with the plan guide. The transcript is saved on the server as it goes. */
export function PlanChat({ initialId, initial, greeting, starters, schoolId, privacy }: { initialId: string | null; initial: Msg[]; greeting: string; starters: string[]; schoolId: string | null; privacy: string }) {
  const router = useRouter();
  const [chatId, setChatId] = useState(initialId);
  const [messages, setMessages] = useState<Msg[]>(initial);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [working, setWorking] = useState("");
  const [error, setError] = useState("");
  const [finished, setFinished] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const follow = useRef(true); // stay at the bottom unless they scrolled up to read

  useEffect(() => {
    if (follow.current && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, working, error, finished, busy]); // busy: the answer buttons take room when they appear

  async function send(text: string) {
    const said = text.trim();
    if (!said || busy) return;
    setBusy(true);
    setError("");
    setWorking("Thinking");
    setDraft("");
    follow.current = true;
    setMessages((m) => [...m, { role: "user", text: said, changes: [] }, { role: "assistant", text: "", changes: [] }]);
    const edit = (f: (m: Msg) => Msg) => setMessages((all) => [...all.slice(0, -1), f(all[all.length - 1])]);
    let ended = false;
    let changed = false;
    let problem = "";
    try {
      const res = await fetch("/api/plan-chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chatId, schoolId, text: said }) });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => null)) as { message?: string } | null;
        problem = body?.message ?? "The guide couldn't be reached. Try again in a minute.";
        ended = true;
      } else {
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let rest = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          const lines = (rest + value).split("\n");
          rest = lines.pop() ?? "";
          for (const line of lines) {
            if (!line) continue;
            const e = JSON.parse(line) as ChatEvent;
            if (e.t === "chat") setChatId(e.id);
            else if (e.t === "text") {
              setWorking("");
              edit((m) => ({ ...m, text: m.text + e.d }));
            } else if (e.t === "working") setWorking(e.label);
            else if (e.t === "changes") {
              changed = true;
              edit((m) => ({ ...m, changes: [...m.changes, ...e.items] }));
              setWorking("Thinking");
            } else if (e.t === "error") {
              problem = e.message;
              ended = true;
            } else if (e.t === "done") ended = true;
          }
        }
      }
    } catch {
      // handled below: the connection dropped before the reply finished
    }
    if (!ended) problem = "The connection dropped. Your message is saved; reload in a moment to see the reply.";
    if (problem) {
      setError(problem);
      setMessages((all) => (all.at(-1)?.text || all.at(-1)?.changes.length ? all : all.slice(0, -1)));
    }
    setWorking("");
    setBusy(false);
    if (changed) router.refresh();
    box.current?.focus({ preventScroll: true });
  }

  async function finish() {
    if (!chatId || busy) return;
    setBusy(true);
    setError("");
    try {
      setFinished(await finishChat(chatId));
    } catch {
      setError("That didn't go through. Try again in a minute.");
    }
    setBusy(false);
  }

  function startOver() {
    setChatId(null);
    setMessages([]);
    setFinished("");
    setError("");
  }

  const last = messages.at(-1);
  const offered = last?.role === "assistant" ? splitChoices(last.text).choices : [];
  // Opened from a school's card in the middle of a conversation: offer that school as well.
  const cameFor = schoolId && messages.length === initial.length ? [starters[0]] : [];
  const choices = busy || finished ? [] : messages.length === 0 ? starters : [...cameFor, ...offered];
  return (
    <section aria-label="Plan guide" className="flex h-[min(46rem,max(28rem,calc(100dvh-23rem)))] flex-col overflow-hidden rounded-2xl border border-line bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-5 py-3">
        <p className="min-w-0 flex-1 basis-56 text-xs text-muted">{privacy}</p>
        {chatId && messages.length > 0 && !finished && (
          <Button type="button" variant="secondary" className="!py-1.5" disabled={busy} onClick={finish}>
            Finish and send recap
          </Button>
        )}
      </header>
      <div
        ref={log}
        role="log"
        aria-live="polite"
        aria-busy={busy}
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        className="flex-1 space-y-5 overflow-y-auto px-5 py-5"
      >
        <ChatText text={greeting} />
        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="ml-auto w-fit max-w-[85%] whitespace-pre-line rounded-2xl rounded-br-md bg-brand px-4 py-2.5 text-brand-ink [overflow-wrap:anywhere]">
              {m.text}
            </div>
          ) : (
            <div key={i} className="max-w-[95%] space-y-3 [overflow-wrap:anywhere]">
              <Saved items={m.changes} />
              {m.text && <ChatText text={splitChoices(m.text).body} />}
            </div>
          ),
        )}
        {working && <p className="text-sm text-muted motion-safe:animate-pulse">{working}…</p>}
        {!busy && !error && last?.role === "user" && <p className="text-sm text-muted">Your message is saved. If the reply isn&apos;t here yet, reload in a moment.</p>}
        {error && (
          <p role="alert" className="rounded-xl bg-danger-soft px-4 py-2.5 text-sm text-danger">
            {error}
          </p>
        )}
        {finished && (
          <div className="space-y-3 rounded-xl border border-line bg-paper p-4 text-sm">
            <p className="font-medium">{finished}</p>
            <Button type="button" variant="secondary" onClick={startOver}>
              Start a new conversation
            </Button>
          </div>
        )}
      </div>
      {!finished && (
        <div className="space-y-3 border-t border-line p-4">
          {choices.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {choices.map((c) => (
                <button key={c} type="button" onClick={() => send(c)} className="rounded-full border border-line bg-surface px-3.5 py-1.5 text-left text-sm font-medium text-brand transition hover:border-brand hover:bg-brand-soft">
                  {c}
                </button>
              ))}
            </div>
          )}
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void send(draft);
            }}
          >
            <textarea
              ref={box}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send(draft);
                }
              }}
              rows={2}
              maxLength={MAX_MESSAGE}
              aria-label="Message the plan guide"
              placeholder="Type your answer"
              className="min-h-[2.75rem] w-full resize-none rounded-lg border border-line bg-surface px-3 py-2.5 text-base text-ink outline-none placeholder:text-muted/70 focus:border-brand focus:ring-2 focus:ring-brand/20 sm:text-sm"
            />
            <Button type="submit" disabled={busy || !draft.trim()}>
              Send
            </Button>
          </form>
        </div>
      )}
    </section>
  );
}
