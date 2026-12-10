"use client";

import { ChoiceMenu } from "@/components/choice-menu";

export function PositionSelect({
  name = "position",
  positions,
  defaultValue = "",
  value,
  onChange,
  required = false,
  form,
  allowBlank = false,
}: {
  name?: string;
  positions: string[];
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  required?: boolean;
  form?: string;
  allowBlank?: boolean;
}) {
  const choices = [...new Set(positions.map((item) => item.trim()).filter(Boolean))];
  const requested = value !== undefined ? value : defaultValue;
  const safe = choices.includes(requested) ? requested : "";
  const showBlank = allowBlank || !required || !safe;
  return (
    <ChoiceMenu
      label="Position"
      name={name}
      form={form}
      required={required}
      value={value !== undefined ? safe : undefined}
      defaultValue={value !== undefined ? undefined : safe}
      onChange={onChange}
      options={[
        ...(showBlank ? [{ value: "", label: required ? "Choose a Position" : "All" }] : []),
        ...choices.map((position) => ({ value: position, label: position })),
      ]}
    />
  );
}
