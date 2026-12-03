import { allows, type Access } from "./access";

/** Crew training sessions already carry one of these module kinds. */
export const CREW_MODULE_TYPES = [
  { value: "campus", label: "Campus" },
  { value: "floor", label: "Floor" },
  { value: "app", label: "App" },
] as const;

export function scheduleShowsDevelopment(who: Access) {
  return allows(who, "view_development");
}

export function scheduleTypeOptions(who: Access) {
  return [
    { value: "all", label: "All" },
    { value: "crew", label: "Crew Training" },
    ...(scheduleShowsDevelopment(who) ? [{ value: "development", label: "Development" }] : []),
    ...CREW_MODULE_TYPES,
  ];
}

export function developmentScheduleHref(
  row: { date: string; storeNumber: string; name: string },
  permitted: boolean,
) {
  if (!permitted) return undefined;
  return `/development?date=${row.date}&store=${row.storeNumber}&q=${encodeURIComponent(row.name)}`;
}
