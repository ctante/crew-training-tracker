export type ScheduleArea = "crew" | "crew-trainer" | "manager-training" | "development";

export const SCHEDULE_AREA_ORDER: { id: ScheduleArea; label: string }[] = [
  { id: "crew", label: "Crew Training" },
  { id: "crew-trainer", label: "Crew Trainer Training" },
  { id: "manager-training", label: "Manager Training" },
  { id: "development", label: "Manager Development" },
];

export function scheduleSessionArea(session: { kind?: string; itemType?: string }): ScheduleArea {
  const label = session.itemType?.trim() ?? "";
  if (session.kind === "development" || label === "Development" || label === "Manager Development") return "development";
  if (label === "Crew Trainer Training") return "crew-trainer";
  if (label === "Manager Training") return "manager-training";
  return "crew";
}

export function scheduleTypeSections<T extends { kind?: string; itemType?: string }>(sessions: T[]) {
  const buckets = new Map<ScheduleArea, T[]>();
  for (const session of sessions) {
    const area = scheduleSessionArea(session);
    const rows = buckets.get(area);
    if (rows) rows.push(session);
    else buckets.set(area, [session]);
  }
  return SCHEDULE_AREA_ORDER.flatMap((section) => {
    const rows = buckets.get(section.id);
    return rows && rows.length > 0 ? [{ id: section.id, label: section.label, sessions: rows }] : [];
  });
}

export function scheduleShowsTrainer(_lockedType?: string | null) {
  return false;
}

export function schedulePeopleCount(sessions: { traineeId?: string | null }[]) {
  const people = new Set<string>();
  for (const session of sessions) {
    const id = session.traineeId?.trim() ?? "";
    if (!id || id.startsWith("open:")) continue;
    people.add(id);
  }
  return people.size;
}

export function schedulePeopleLabel(area: ScheduleArea, count: number) {
  const noun = area === "manager-training" || area === "development" ? "Manager" : "Trainee";
  return `${count} ${count === 1 ? noun : `${noun}s`}`;
}
