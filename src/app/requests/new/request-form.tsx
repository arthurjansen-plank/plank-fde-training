"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

import { fileRequest, type FormState } from "./actions";

// The request form, for filing a request and for editing one. Native selects
// and a plain <form action> submit without JavaScript; useActionState adds
// the pending state and keeps the errors.

type Option = { value: string; label: string };

type RequestFormProps = {
  teams: Option[];
  priorities: Option[];
  // The Server Action to submit to: filing by default, or a bound edit.
  action?: (state: FormState, formData: FormData) => Promise<FormState>;
  // What the fields start with: empty to file, the request's values to edit.
  initialValues?: FormState["values"];
  submitLabel?: string;
  pendingLabel?: string;
};

export function RequestForm({
  teams,
  priorities,
  action = fileRequest,
  initialValues = {},
  submitLabel = "File request",
  pendingLabel = "Filing…",
}: RequestFormProps) {
  const [state, formAction, pending] = useActionState(action, {
    values: initialValues,
  });
  const values = state.values ?? {};
  const errors = state.errors ?? {};

  return (
    <form action={formAction} className="grid max-w-xl gap-5" noValidate>
      <Field id="title" label="Title" errors={errors.title}>
        <Input
          id="title"
          name="title"
          maxLength={120}
          defaultValue={values.title}
          placeholder="Renew the office lease"
          aria-invalid={errors.title ? true : undefined}
          aria-describedby={errors.title ? "title-error" : undefined}
        />
      </Field>

      <Field id="details" label="Details" errors={errors.details}>
        <Textarea
          id="details"
          name="details"
          rows={5}
          maxLength={2000}
          defaultValue={values.details}
          placeholder="What is needed, and by when"
          aria-invalid={errors.details ? true : undefined}
          aria-describedby={errors.details ? "details-error" : undefined}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="team" label="Team" errors={errors.team}>
          <NativeSelect
            id="team"
            name="team"
            defaultValue={values.team ?? ""}
            className="w-full"
            aria-invalid={errors.team ? true : undefined}
            aria-describedby={errors.team ? "team-error" : undefined}
          >
            <NativeSelectOption value="" disabled>
              Choose a team
            </NativeSelectOption>
            {teams.map((team) => (
              <NativeSelectOption key={team.value} value={team.value}>
                {team.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>

        <Field id="priority" label="Priority" errors={errors.priority}>
          <NativeSelect
            id="priority"
            name="priority"
            defaultValue={values.priority ?? "medium"}
            className="w-full"
            aria-invalid={errors.priority ? true : undefined}
            aria-describedby={errors.priority ? "priority-error" : undefined}
          >
            {priorities.map((priority) => (
              <NativeSelectOption key={priority.value} value={priority.value}>
                {priority.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </div>

      <div>
        <Button type="submit" disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}

function Field({
  id,
  label,
  errors,
  children,
}: {
  id: string;
  label: string;
  errors?: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children}
      {errors?.length ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {errors[0]}
        </p>
      ) : null}
    </div>
  );
}
