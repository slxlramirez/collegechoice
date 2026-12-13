"use client";

import { useActionState, useEffect, useRef } from "react";
import { addTask, type TaskFormState } from "@/app/(app)/schools/actions";
import { Button, Input, Select } from "@/components/ui";

export function AddTaskForm({ schoolId, schools }: { schoolId?: string; schools?: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<TaskFormState, FormData>(addTask, { status: "idle" });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "saved") ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-2">
      {schoolId && <input type="hidden" name="schoolId" value={schoolId} />}
      <Input name="title" required maxLength={200} placeholder="Add a to-do, e.g. Schedule a campus visit" aria-label="To-do" />
      <div className="flex flex-wrap gap-2">
        <Input name="dueDate" type="date" aria-label="Due date" className="w-auto" />
        <Select name="owner" defaultValue="both" aria-label="Who" className="w-auto">
          <option value="student">Student</option>
          <option value="parent">Parent</option>
          <option value="both">Both</option>
        </Select>
        {!schoolId && schools && (
          <Select name="schoolId" defaultValue="" aria-label="School" className="w-auto">
            <option value="">All schools</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        )}
        <input type="hidden" name="category" value="other" />
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? "Adding…" : "Add"}
        </Button>
      </div>
      {state.status === "error" && <p className="text-sm text-danger">{state.message}</p>}
    </form>
  );
}
