"use client";

import { useState, useTransition } from "react";
import { moveSchool, removeNote } from "./actions";

const box = "flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface font-bold text-muted hover:text-ink disabled:opacity-30";

export function MoveButtons({ schoolId, name, first, last }: { schoolId: string; name: string; first: boolean; last: boolean }) {
  const [saving, start] = useTransition();
  const [error, setError] = useState("");
  const move = (by: -1 | 1) => start(async () => setError((await moveSchool(schoolId, by)).error ?? ""));
  return (
    <span className="inline-flex items-center gap-1.5">
      <button type="button" className={box} disabled={saving || first} onClick={() => move(-1)} aria-label={`Move ${name} up`}>
        ↑
      </button>
      <button type="button" className={box} disabled={saving || last} onClick={() => move(1)} aria-label={`Move ${name} down`}>
        ↓
      </button>
      {error && <span className="text-danger">{error}</span>}
    </span>
  );
}

export function RemoveNote({ schoolId, noteId }: { schoolId: string; noteId: string }) {
  const [saving, start] = useTransition();
  return (
    <button type="button" disabled={saving} onClick={() => start(() => removeNote(schoolId, noteId))} className="hover:text-danger">
      {saving ? "Removing…" : "Remove"}
    </button>
  );
}
