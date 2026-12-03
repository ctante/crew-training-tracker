import { allows, type Access } from "./access";

export type TrainingArea = "crew" | "crew-trainer" | "manager-training" | "development";

const TRAINING_AREAS: { value: TrainingArea; label: string }[] = [
  { value: "crew", label: "Crew Training" },
  { value: "crew-trainer", label: "Crew Trainer Training" },
  { value: "manager-training", label: "Manager Training" },
  { value: "development", label: "Manager Development" },
];

export function trainingAreaAllowed(who: Access, area: string): area is TrainingArea {
  if (area === "crew") return true;
  if (area === "crew-trainer") return allows(who, "view_crew_trainer_training");
  if (area === "manager-training") return allows(who, "view_manager_training");
  if (area === "development") return allows(who, "view_development");
  return false;
}

export function trainingAreaLabel(area: TrainingArea) {
  return TRAINING_AREAS.find((item) => item.value === area)?.label ?? "Crew Training";
}

export function reportTypeOptions(who: Access) {
  return TRAINING_AREAS.filter((item) => trainingAreaAllowed(who, item.value));
}

export function scheduleShowsDevelopment(who: Access) {
  return allows(who, "view_development");
}

export function scheduleTypeOptions(who: Access) {
  return [{ value: "all", label: "All" }, ...reportTypeOptions(who)];
}

export function scheduleHasRows(type: string) {
  return type === "all" || type === "crew" || type === "development";
}

export function developmentScheduleHref(
  row: { date: string; storeNumber: string; name: string },
  permitted: boolean,
) {
  if (!permitted) return undefined;
  const base = `/development?date=${row.date}&store=${row.storeNumber}`;
  return row.name ? `${base}&q=${encodeURIComponent(row.name)}` : base;
}
