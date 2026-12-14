"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui";
import { StudentLoanFields } from "@/components/student-loan-fields";
import type { StudentLoanMode } from "@/lib/loans";
import { saveStudentLoan, type LoanState } from "./loan-actions";

export function StudentLoanForm({ mode: initialMode, perYear: initialPerYear, whose }: { mode: StudentLoanMode; perYear: number | null; whose: string }) {
  const [state, action, pending] = useActionState<LoanState, FormData>(saveStudentLoan, { status: "idle" });
  const [mode, setMode] = useState<StudentLoanMode>(initialMode);
  const [perYear, setPerYear] = useState(initialPerYear != null ? String(initialPerYear) : "");
  return (
    <form action={action} className="space-y-4">
      <StudentLoanFields mode={mode} perYear={perYear} onMode={setMode} onPerYear={setPerYear} whose={whose} />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        {state.message && <p className={`text-sm ${state.status === "error" ? "text-danger" : "text-good"}`}>{state.message}</p>}
      </div>
    </form>
  );
}
