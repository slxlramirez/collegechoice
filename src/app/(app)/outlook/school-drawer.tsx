"use client";

import { useCallback, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";

export type DrawerSchool = { id: string; name: string; detail: ReactNode };

const PREFIX = "#s-";

/**
 * The per-school explanation, in a drawer from the right. Any link to `#s-<schoolId>` on the page
 * opens it (the gap rows, the headline cards), so the URL is shareable and Back closes it.
 * Native <dialog>: Esc, focus trap and the inert page behind come from the browser.
 */
export function SchoolDrawer({ schools }: { schools: DrawerSchool[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [id, setId] = useState<string | null>(null);
  // Opened by clicking a link (a history entry was pushed), so closing should go Back.
  const pushed = useRef(false);

  useEffect(() => {
    const sync = (fromNav: boolean) => {
      const h = window.location.hash;
      const next = h.startsWith(PREFIX) && schools.some((s) => s.id === h.slice(PREFIX.length)) ? h.slice(PREFIX.length) : null;
      pushed.current = fromNav && next != null;
      setId(next);
    };
    sync(false);
    const onHash = () => sync(true);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [schools]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (id && !d.open) d.showModal();
    if (!id && d.open) d.close();
    document.documentElement.style.overflow = id ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [id]);

  const close = useCallback(() => {
    if (pushed.current) {
      window.history.back(); // hashchange closes it
    } else {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      setId(null);
    }
  }, []);

  // Moving between schools replaces the entry, so one Back still leaves the drawer.
  const go = (to: string) => {
    window.history.replaceState(null, "", PREFIX + to);
    setId(to);
  };

  const i = schools.findIndex((s) => s.id === id);
  const current = schools[i];
  const prev = i > 0 ? schools[i - 1] : null;
  const next = i >= 0 && i < schools.length - 1 ? schools[i + 1] : null;

  return (
    <dialog
      ref={ref}
      aria-label={current ? `${current.name}: aid outlook` : "Aid outlook"}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close(); // the backdrop
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" && prev) go(prev.id);
        if (e.key === "ArrowRight" && next) go(next.id);
      }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-xl bg-transparent p-0 text-ink outline-none backdrop:bg-ink/30 backdrop:backdrop-blur-[2px] open:translate-x-0 transition-transform duration-200 ease-out starting:open:translate-x-full"
    >
      {current && (
        <div className="flex h-full flex-col border-l border-line bg-surface shadow-2xl">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">
              Aid outlook · {i + 1} of {schools.length}
            </p>
            <div className="flex items-center gap-1">
              <NavButton label={prev ? `Previous: ${prev.name}` : "Previous"} disabled={!prev} onClick={() => prev && go(prev.id)}>
                ‹
              </NavButton>
              <NavButton label={next ? `Next: ${next.name}` : "Next"} disabled={!next} onClick={() => next && go(next.id)}>
                ›
              </NavButton>
              <NavButton label="Close" onClick={close} autoFocus>
                ✕
              </NavButton>
            </div>
          </div>
          <div key={current.id} className="flex-1 overflow-y-auto overscroll-contain px-6 py-6">
            {current.detail}
          </div>
          {(prev || next) && (
            <div className="grid grid-cols-2 gap-2 border-t border-line px-5 py-3 text-sm">
              <span>
                {prev && (
                  <button type="button" onClick={() => go(prev.id)} className="max-w-full truncate text-left text-muted hover:text-brand">
                    ← {prev.name}
                  </button>
                )}
              </span>
              <span className="text-right">
                {next && (
                  <button type="button" onClick={() => go(next.id)} className="max-w-full truncate text-right text-muted hover:text-brand">
                    {next.name} →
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
