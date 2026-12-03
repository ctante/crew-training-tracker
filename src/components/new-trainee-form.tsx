"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createTraineeAction } from "@/app/actions";
import { ChoiceMenu } from "@/components/choice-menu";
import { EmployeeNameField } from "@/components/employee-name-field";
import { primaryButton } from "@/components/ui";

export function NewTraineeForm({
  stores,
}: {
  stores: { id: string; number: string; name: string }[];
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <form
      className="grid max-w-xl gap-4 rounded-3xl border border-line bg-card p-5 shadow-sm"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setError("");
        startTransition(async () => {
          const result = await createTraineeAction({
            name: String(form.get("name") || ""),
            storeId: String(form.get("storeId") || ""),
            language: String(form.get("language") || ""),
            path: String(form.get("path") || ""),
          });
          if ("error" in result && result.error) {
            setError(result.error);
            return;
          }
          if ("id" in result && result.id) router.push(`/trainees/${result.id}`);
        });
      }}
    >
      <EmployeeNameField storeField="storeId" label="Name" />
      <ChoiceMenu
        label="Restaurant"
        name="storeId"
        required
        defaultValue={stores[0]?.id ?? ""}
        options={stores.map((store) => ({ value: store.id, label: store.number }))}
      />
      <ChoiceMenu
        label="Language"
        name="language"
        defaultValue="en"
        options={[
          { value: "en", label: "English" },
          { value: "es", label: "Spanish" },
        ]}
      />
      <ChoiceMenu
        label="Path"
        name="path"
        required
        defaultValue=""
        options={[
          { value: "", label: "Choose a Path" },
          { value: "SERVICE", label: "Service" },
          { value: "PRODUCTION", label: "Production" },
        ]}
      />
      {error ? <p className="text-sm text-brick-dark">{error}</p> : null}
      <button className={primaryButton} disabled={pending} type="submit">
        {pending ? "Adding" : "Create schedule"}
      </button>
      <p className="text-sm text-ink/60">
        Foundation is included for everyone. Service or Production is the rest of this schedule. The other section stays saved and hidden. Position comes from the roster when the name matches one person. Maintenance is saved as Crew Person.
      </p>
    </form>
  );
}
