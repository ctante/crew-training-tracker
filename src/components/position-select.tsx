"use client";

import { ChoiceMenu } from "@/components/choice-menu";

export function PositionSelect({
  name = "position",
  positions,
  defaultValue = "",
  required = false,
  form,
  allowBlank = false,
}: {
  name?: string;
  positions: string[];
  defaultValue?: string;
  required?: boolean;
  form?: string;
  allowBlank?: boolean;
}) {
  const options = [...new Set([defaultValue, ...positions].map((item) => item.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "en", { sensitivity: "base" }),
  );
  return (
    <ChoiceMenu
      label="Position"
      name={name}
      form={form}
      required={required}
      defaultValue={defaultValue}
      options={[
        ...(allowBlank || !required || !defaultValue ? [{ value: "", label: required ? "Choose a Position" : "All" }] : []),
        ...options.map((position) => ({ value: position, label: position })),
      ]}
    />
  );
}
