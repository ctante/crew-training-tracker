"use client";

import { useState } from "react";
import { addDevelopmentPersonAction } from "@/app/actions";
import { ChoiceMenu } from "@/components/choice-menu";
import { EmployeeNameField } from "@/components/employee-name-field";
import { PositionSelect } from "@/components/position-select";
import { primaryButton } from "@/components/ui";
import { TRAINER_POSITION_ORDER, rosterTrainerPosition } from "@/lib/constants";

export function AddTrainerForm({
  stores,
  filterStore,
  filterPosition,
}: {
  stores: { id: string; number: string }[];
  filterStore: string;
  filterPosition: string;
}) {
  const [storeId, setStoreId] = useState(stores[0]?.id ?? "");
  const [position, setPosition] = useState("Crew Trainer");

  return (
    <form action={addDevelopmentPersonAction} className="mb-6 rounded-3xl border border-line bg-card p-4">
      <p className="text-sm text-ink/70">Store, name, and position. This does not assign hours.</p>
      <input type="hidden" name="returnTo" value="roster" />
      <input type="hidden" name="filterStore" value={filterStore} />
      <input type="hidden" name="filterPosition" value={filterPosition} />
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <ChoiceMenu
          label="Store"
          name="storeId"
          required
          value={storeId}
          onChange={setStoreId}
          options={stores.map((choice) => ({ value: choice.id, label: choice.number }))}
        />
        <EmployeeNameField
          storeField="storeId"
          label="Name"
          onPerson={(person) => {
            setPosition(rosterTrainerPosition(person.position) ?? "");
            setStoreId((current) => current || person.storeId);
          }}
        />
        <PositionSelect
          name="position"
          positions={[...TRAINER_POSITION_ORDER]}
          value={position}
          onChange={setPosition}
          required
        />
        <button className={primaryButton} type="submit">
          Save Person
        </button>
      </div>
    </form>
  );
}
