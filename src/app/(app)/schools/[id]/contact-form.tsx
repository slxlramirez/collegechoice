"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button, Input, Select } from "@/components/ui";
import { addContact, type ContactFormState } from "../actions";

export function AddContactForm({ schoolId }: { schoolId: string }) {
  const [state, action, pending] = useActionState<ContactFormState, FormData>(addContact.bind(null, schoolId), { status: "idle" });
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "saved") ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="grid gap-2 sm:grid-cols-2">
      <Input name="name" required maxLength={120} placeholder="Name (e.g. Maria Lopez)" aria-label="Name" />
      <Input name="title" maxLength={160} placeholder="Title (e.g. Admissions counselor)" aria-label="Title" />
      <Select name="role" defaultValue="admissions_counselor" aria-label="What they handle">
        <option value="admissions_counselor">Admissions counselor</option>
        <option value="admissions">Admissions</option>
        <option value="financial_aid">Financial aid</option>
        <option value="scholarships">Scholarships</option>
        <option value="department">Engineering / department</option>
        <option value="honors">Honors</option>
        <option value="housing">Housing</option>
        <option value="other">Other</option>
      </Select>
      <Input name="email" type="email" maxLength={200} placeholder="Email" aria-label="Email" />
      <Input name="phone" maxLength={60} placeholder="Phone" aria-label="Phone" />
      <Input name="notes" maxLength={500} placeholder="How you know them (met at Preview Day…)" aria-label="Notes" />
      {state.status === "error" && <p className="text-sm text-danger sm:col-span-2">{state.message}</p>}
      <div className="sm:col-span-2">
        <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Adding…" : "Add contact"}</Button>
      </div>
    </form>
  );
}
