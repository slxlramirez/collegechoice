"use client";

import { useActionState, useEffect, useRef } from "react";
import type { School } from "@/db/schema";
import { SCHOOL_STATUSES } from "@/db/enums";
import { STATUS_LABELS } from "@/lib/schools";
import { Button, Input, Label, Select } from "@/components/ui";
import {
  addSchool,
  deleteSchool,
  updateSchool,
  type SchoolFormState,
} from "./actions";

const INITIAL_STATE = { status: "idle" } as SchoolFormState;

function Fields({
  school,
  idPrefix,
  compact = false,
}: {
  school?: School;
  idPrefix: string;
  compact?: boolean;
}) {
  const id = (k: string) => `${idPrefix}-${k}`;
  return (
    <>
      <div>
        <Label htmlFor={id("name")}>School</Label>
        <Input
          id={id("name")}
          name="name"
          required
          maxLength={120}
          defaultValue={school?.name}
          placeholder="Trinity University"
        />
      </div>
      <div>
        <Label htmlFor={id("program")}>
          Program or college{" "}
          <span className="font-normal text-muted">(optional)</span>
        </Label>
        <Input
          id={id("program")}
          name="program"
          maxLength={120}
          defaultValue={school?.program}
          placeholder="College of Engineering"
        />
      </div>
      {!compact && (
        <div className="grid grid-cols-[1fr_6rem] gap-3">
          <div>
            <Label htmlFor={id("city")}>City</Label>
            <Input
              id={id("city")}
              name="city"
              maxLength={80}
              defaultValue={school?.city}
            />
          </div>
          <div>
            <Label htmlFor={id("state")}>State</Label>
            <Input
              id={id("state")}
              name="state"
              maxLength={40}
              defaultValue={school?.state}
              placeholder="TX"
            />
          </div>
        </div>
      )}
      <div>
        <Label htmlFor={id("website")}>
          Website
          {compact && (
            <span className="font-normal text-muted">
              {" "}
              (optional, we look it up)
            </span>
          )}
        </Label>
        <Input
          id={id("website")}
          name="website"
          maxLength={300}
          defaultValue={school?.website}
          placeholder="trinity.edu"
        />
      </div>
      <div>
        <Label htmlFor={id("status")}>Status</Label>
        <Select
          id={id("status")}
          name="status"
          defaultValue={school?.status ?? "considering"}
        >
          {SCHOOL_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </Select>
      </div>
    </>
  );
}

export function AddSchoolForm() {
  const [state, action, pending] = useActionState<SchoolFormState, FormData>(
    addSchool,
    INITIAL_STATE,
  );
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "saved") formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="space-y-4">
      <Fields idPrefix="add" compact />
      {state.status === "error" && (
        <p className="text-sm text-danger">{state.message}</p>
      )}
      {state.status === "saved" && (
        <p className="text-sm text-good">{state.message}</p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Adding…" : "Add school"}
      </Button>
    </form>
  );
}

export function EditSchoolForm({ school }: { school: School }) {
  const [state, action, pending] = useActionState<SchoolFormState, FormData>(
    updateSchool.bind(null, school.id),
    INITIAL_STATE,
  );

  return (
    <form action={action} className="space-y-4">
      {/* React resets a form after its action runs, back to each field's initial default. Keying the
          fields on the save time remounts them with the saved values, so a later save can't revert. */}
      <div key={school.updatedAt.getTime()} className="space-y-4">
        <Fields school={school} idPrefix="edit" />
        <div>
          <Label htmlFor="edit-notes">Notes</Label>
          <textarea
            id="edit-notes"
            name="notes"
            rows={6}
            maxLength={5000}
            defaultValue={school.notes}
            placeholder="Visit impressions, questions to ask, deadlines…"
            className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-ink placeholder:text-muted/70 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
          />
        </div>
      </div>
      {state.status === "error" && (
        <p className="text-sm text-danger">{state.message}</p>
      )}
      {state.status === "saved" && (
        <p className="text-sm text-good">{state.message}</p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save changes"}
      </Button>
    </form>
  );
}

export function DeleteSchoolButton({
  schoolId,
  name,
}: {
  schoolId: string;
  name: string;
}) {
  return (
    <form
      action={deleteSchool}
      onSubmit={(e) => {
        if (
          !confirm(`Remove ${name} from your list? Its notes are deleted too.`)
        )
          e.preventDefault();
      }}
    >
      <input type="hidden" name="schoolId" value={schoolId} />
      <Button type="submit" variant="ghost" className="px-0 hover:text-danger">
        Remove school
      </Button>
    </form>
  );
}
