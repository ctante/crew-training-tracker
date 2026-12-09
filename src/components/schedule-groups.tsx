"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Disclosure } from "@/components/disclosure";
import { subscribeSectionExpand } from "@/components/section-expand";
import { Flag } from "@/components/ui";
import { developmentDurationLabel } from "@/lib/development-hours";
import { storeLabel } from "@/lib/format";
import { schedulePeopleCount, schedulePeopleLabel, scheduleTypeSections } from "@/lib/schedule-sections";
import { sessionSurface } from "@/lib/session-tone";
import type { ScheduleSession } from "@/lib/types";

export function ScheduleTypeSections({ sessions, empty }: { sessions: ScheduleSession[]; empty: string }) {
  const sections = useMemo(() => scheduleTypeSections(sessions), [sessions]);
  const viewKey = `${sections.map((section) => section.id).join(",")}:${sessions.map((session) => session.id).join(",")}`;
  const [trackedView, setTrackedView] = useState(viewKey);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (trackedView !== viewKey) {
    setTrackedView(viewKey);
    setOpen({});
  }
  useEffect(
    () =>
      subscribeSectionExpand((expanded) => {
        setOpen(Object.fromEntries(sections.map((section) => [section.id, expanded])));
      }),
    [sections],
  );

  if (sections.length === 0) return <ScheduleGroups sessions={[]} empty={empty} />;

  return (
    <div className="mt-3 space-y-3">
      {sections.map((section) => {
        const expanded = open[section.id] === true;
        const countLabel = schedulePeopleLabel(section.id, schedulePeopleCount(section.sessions));
        return (
          <section key={section.id} className="rounded-3xl border border-line bg-card" data-schedule-section={section.id}>
            <button
              type="button"
              className="flex w-full items-baseline justify-between gap-3 px-4 py-3 text-left"
              aria-expanded={expanded}
              onClick={() => setOpen((current) => ({ ...current, [section.id]: !expanded }))}
            >
              <Disclosure open={expanded} className="min-w-0 items-baseline">
                <span className="font-display text-2xl">{section.label}</span>
              </Disclosure>
              <span className="text-sm font-semibold">{countLabel}</span>
            </button>
            <div className={expanded ? "px-4 pb-4" : "hidden px-4 pb-4 print:block"}>
              <ScheduleGroups sessions={section.sessions} empty={empty} inlineActivities={section.id === "development"} />
            </div>
          </section>
        );
      })}
    </div>
  );
}

export function ScheduleGroups({
  sessions,
  empty,
  inlineActivities = false,
}: {
  sessions: ScheduleSession[];
  empty: string;
  inlineActivities?: boolean;
}) {
  const groups = useMemo(() => {
    const map = new Map<string, ScheduleSession[]>();
    for (const session of [...sessions].sort((a, b) => a.date.localeCompare(b.date) || a.sortOrder - b.sortOrder)) {
      map.set(session.traineeId, [...(map.get(session.traineeId) ?? []), session]);
    }
    return [...map.entries()].sort(
      (a, b) => a[1][0].storeNumber.localeCompare(b[1][0].storeNumber) || a[1][0].traineeName.localeCompare(b[1][0].traineeName),
    );
  }, [sessions]);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  if (groups.length === 0) {
    return <p className="mt-2 rounded-3xl border border-dashed border-line bg-card px-4 py-8 text-center text-sm text-ink/70">{empty}</p>;
  }

  if (inlineActivities) {
    return (
      <div className="mt-3 space-y-3">
        {groups.map(([traineeId, rows]) => {
          const overdueCount = rows.filter((session) => session.overdue).length;
          const todayCount = rows.filter((session) => session.dueToday).length;
          return (
            <section
              key={traineeId}
              className={`rounded-3xl border px-4 py-3 ${sessionSurface({ overdue: overdueCount > 0, dueToday: todayCount > 0 })}`}
              data-schedule-person={traineeId}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 sm:max-w-[40%]">
                  <span className="block text-xs font-semibold uppercase tracking-[0.12em] text-ink/55">{storeLabel(rows[0].storeNumber)}</span>
                  <span className="block text-lg font-semibold">{rows[0].traineeName}</span>
                </div>
                <div className="flex w-full min-w-0 flex-col gap-2 sm:ml-auto sm:w-auto sm:max-w-md sm:flex-1">
                  {rows.map((session) => (
                    <SessionCard key={session.id} session={session} omitPerson />
                  ))}
                </div>
              </div>
            </section>
          );
        })}
      </div>
    );
  }

  return (
    <div className="mt-3">
      <div className="mb-3 flex flex-wrap gap-2">
        <button
          type="button"
          className="min-h-11 rounded-full border border-line bg-card px-4 text-sm font-semibold"
          onClick={() => setOpen(Object.fromEntries(groups.map(([id]) => [id, true])))}
        >
          Expand all
        </button>
        <button
          type="button"
          className="min-h-11 rounded-full border border-line bg-card px-4 text-sm font-semibold"
          onClick={() => setOpen(Object.fromEntries(groups.map(([id]) => [id, false])))}
        >
          Collapse all
        </button>
      </div>
      <div className="space-y-3">
        {groups.map(([traineeId, rows]) => {
          const expanded = open[traineeId] === true;
          const overdueCount = rows.filter((session) => session.overdue).length;
          const todayCount = rows.filter((session) => session.dueToday).length;
          return (
            <section key={traineeId} className={`rounded-3xl border ${sessionSurface({ overdue: overdueCount > 0, dueToday: todayCount > 0 })}`}>
              <button
                type="button"
                className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left"
                aria-expanded={expanded}
                onClick={() => setOpen((current) => ({ ...current, [traineeId]: !expanded }))}
              >
                <Disclosure open={expanded} className="min-w-0 flex-1">
                  <span>
                    <span className="block text-xs font-semibold uppercase tracking-[0.12em] text-ink/55">{storeLabel(rows[0].storeNumber)}</span>
                    <span className="block text-lg font-semibold">{rows[0].traineeName}</span>
                    <span className="mt-1 block text-sm text-ink/70">
                      {rows.length} {rows.length === 1 ? "session" : "sessions"}
                      {todayCount > 0 ? ` · ${todayCount} today` : ""}
                      {overdueCount > 0 ? ` · ${overdueCount} overdue` : ""}
                    </span>
                  </span>
                </Disclosure>
              </button>
              {expanded ? (
                <div className="space-y-2 px-4 pb-4">
                  {rows.map((session) => (
                    <SessionCard key={session.id} session={session} />
                  ))}
                </div>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function SessionCard({ session, omitPerson = false }: { session: ScheduleSession; omitPerson?: boolean }) {
  const duration = omitPerson ? developmentDurationLabel(session.timeLabel) : "";
  return (
    <Link
      href={session.href || `/trainees/${session.traineeId}#module-${session.sortOrder}`}
      className={`block border shadow-sm ${omitPerson ? "rounded-2xl px-3 py-2" : "rounded-3xl px-4 py-3"} ${sessionSurface({ overdue: session.overdue, dueToday: session.dueToday })}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-ink/45">
            {session.itemType || "Crew Training"} · {formatDate(session.date)}
            {session.kind === "development" ? "" : ` · ${session.sectionTitle}`}
            {!omitPerson && session.timeLabel ? ` · ${session.timeLabel}` : ""}
          </p>
          <p className="font-semibold">{session.moduleName}</p>
          {duration ? <p className="text-sm text-ink/70">{duration}</p> : null}
        </div>
        <div className="flex flex-wrap gap-1">
          {session.overdue ? <Flag kind="overdue">Overdue</Flag> : null}
          {session.dueToday ? <Flag kind="today">Due today</Flag> : null}
          {session.traineeStatus === "PAUSED" ? <Flag kind="paused">Paused</Flag> : null}
          {session.kind === "development" ? (
            <Flag kind="review">Development</Flag>
          ) : (
            <Flag kind={session.kind === "campus" ? "campus" : session.kind === "app" ? "app" : "floor"}>
              {session.kind === "campus" ? "Campus" : session.kind === "app" ? "App" : "Floor"}
            </Flag>
          )}
        </div>
      </div>
      {omitPerson ? null : (
        <p className="mt-1 text-sm text-ink/70">
          {session.kind === "development"
            ? session.trainerName || "—"
            : session.trainerName
              ? session.trainerName
              : "Trainer not assigned"}
          {session.trainerIsGm ? " · GM" : ""}
        </p>
      )}
    </Link>
  );
}

function formatDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
