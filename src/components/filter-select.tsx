"use client";

import { useRouter } from "next/navigation";
import { ChoiceMenu } from "@/components/choice-menu";

export function FilterSelect({
  label,
  name,
  value,
  options,
  basePath,
  query,
  clear = [],
}: {
  label: string;
  name: string;
  value: string;
  options: { value: string; label: string }[];
  basePath: string;
  query: Record<string, string>;
  clear?: string[];
}) {
  const router = useRouter();
  return (
    <ChoiceMenu
      label={label}
      className="min-w-40 flex-1"
      value={value}
      options={options}
      onChange={(chosen) => {
        const next = new URLSearchParams();
        for (const [key, item] of Object.entries(query)) {
          if (item && key !== name && !clear.includes(key)) next.set(key, item);
        }
        if (chosen) next.set(name, chosen);
        if (name === "range" && chosen !== "custom") {
          next.delete("from");
          next.delete("to");
        }
        const text = next.toString();
        router.push(text ? `${basePath}?${text}` : basePath);
      }}
    />
  );
}
