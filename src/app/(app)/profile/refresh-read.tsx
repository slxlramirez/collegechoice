"use client";

import { useState, useTransition } from "react";
import { refreshCoachRead } from "./actions";

export function RefreshRead({ label = "Fresh read" }: { label?: string }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  return (
    <span className="text-sm">
      <button
        type="button"
        disabled={pending}
        onClick={() => start(async () => setErr((await refreshCoachRead()).error ?? ""))}
        className="font-medium text-brand hover:underline"
      >
        {pending ? "Reading…" : label}
      </button>
      {err && <span className="ml-2 text-danger">{err}</span>}
    </span>
  );
}
