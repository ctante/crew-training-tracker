import Link from "next/link";
import { Suspense } from "react";
import { FilterSelect } from "@/components/filter-select";
import { ScheduleGroups, ScheduleTypeSections } from "@/components/schedule-groups";
import { TraineeSearch } from "@/components/trainee-search";
import { PageHeader } from "@/components/ui";
import { access } from "@/lib/access";
import { groupByTrainerPosition } from "@/lib/constants";
import { getSchedule } from "@/lib/data";
import { formatMonth, formatShortDate, monthGrid, one, sessionWindow, shiftMonth, storeLabel, withParams } from "@/lib/format";
import { scheduleHasRows, scheduleTypeOptions } from "@/lib/schedule";
import { scheduleShowsTrainer } from "@/lib/schedule-sections";

export const dynamic = "force-dynamic";

export const metadata = { title: "Schedule" };

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function SchedulePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <ScheduleScreen searchParams={searchParams} />;
}

export async function ScheduleScreen({
  searchParams,
  lockedType,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  lockedType?: "crew" | "development";
}) {
  const params = await searchParams;
  const storeNumber = one(params.store);
  // The main Schedule and the Crew Training schedule have no Trainer filter, so an old trainer link shows everyone.
  const showTrainer = scheduleShowsTrainer(lockedType);
  const trainerId = showTrainer ? one(params.trainer) : "";
  const selected = one(params.date);
  const tab = one(params.tab) || "scheduled";
  const query = one(params.q);
  const range = one(params.range) || "today";
  const who = await access();
  const typeOptions = scheduleTypeOptions(who);
  const requestedType = one(params.type) || "all";
  const type = lockedType ?? (typeOptions.some((option) => option.value === requestedType) ? requestedType : "all");
  const path = lockedType === "crew" ? "/crew-training/schedule" : lockedType === "development" ? "/manager-development/schedule" : "/schedule";
  const data = await getSchedule(
    {
      storeNumber,
      trainerId,
      month: one(params.month),
      query,
    },
    who,
  );
  const window = sessionWindow(data.today, range, one(params.from), one(params.to));
  const inWindow = (date: string) => date >= window.start && date <= window.end;
  const current = {
    store: storeNumber,
    trainer: trainerId,
    month: data.month,
    date: selected,
    tab,
    q: query,
    range: window.range,
    type: lockedType ? "" : type,
    from: window.range === "custom" ? window.start : "",
    to: window.range === "custom" ? window.end : "",
  };
  const matchesType = (session: (typeof data.sessions)[number]) => {
    if (!scheduleHasRows(type)) return false;
    if (type === "development") return session.kind === "development";
    if (type === "crew") return session.kind !== "development";
    return true;
  };
  const visibleSessions = data.sessions.filter(matchesType);
  const visibleDone = data.done.filter(matchesType);
  const monthSessions = visibleSessions.filter((session) => session.date.startsWith(data.month));
  const overdue = visibleSessions.filter((session) => session.overdue);
  const upcoming = visibleSessions.filter((session) => inWindow(session.date));
  const doneInRange = visibleDone.filter((session) => inWindow(session.date));
  const listedSessions = tab === "overdue" ? overdue : tab === "done" ? doneInRange : upcoming;
  const listEmpty = tab === "overdue" ? "No overdue sessions." : tab === "done" ? "No completed sessions in these dates." : "No open sessions in these dates.";
  const peopleByDay = new Map<string, Set<string>>();
  for (const session of monthSessions) {
    const people = peopleByDay.get(session.date) ?? new Set<string>();
    people.add(session.traineeId);
    peopleByDay.set(session.date, people);
  }
  const counts = new Map([...peopleByDay].map(([date, people]) => [date, people.size]));
  const cells = monthGrid(data.month);
  const store = data.locked ? data.stores[0] : data.stores.find((item) => item.number === storeNumber);

  return (
    <div>
      <PageHeader
        kicker="Agenda"
        title={store ? storeLabel(store.number) : "All Restaurants"}
        description={
          lockedType === "crew"
            ? "Crew Training only."
            : lockedType === "development"
              ? "Development activities for the selected date."
              : store
                ? `GM ${store.gmNames.join(", ") || "not listed"}. This schedule lists the training types you can open.`
                : "This schedule lists the training types you can open."
        }
      />
      <div className="mb-4 max-w-xs">
        <Suspense fallback={null}>
          <TraineeSearch />
        </Suspense>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <FilterSelect
          label="Dates"
          name="range"
          value={window.range}
          basePath={path}
          query={current}
          clear={["date"]}
          options={[
            { value: "today", label: "Today" },
            { value: "yesterday", label: "Yesterday" },
            { value: "tomorrow", label: "Tomorrow" },
            { value: "this-week", label: "This week" },
            { value: "last-week", label: "Last week" },
            { value: "next-week", label: "Next week" },
            { value: "this-month", label: "This month" },
            { value: "custom", label: "Custom" },
          ]}
        />
        {data.locked ? null : (
          <FilterSelect
            label="Restaurant"
            name="store"
            value={storeNumber}
            basePath={path}
            query={current}
            clear={["trainer"]}
            options={[{ value: "", label: "All restaurants" }, ...data.stores.map((item) => ({ value: item.number, label: storeLabel(item.number) }))]}
          />
        )}
        {showTrainer ? (
          <FilterSelect
            label="Trainer"
            name="trainer"
            value={trainerId}
            basePath={path}
            query={current}
            options={[
              { value: "", label: "All qualified trainers" },
              ...groupByTrainerPosition(data.trainers).flatMap((group) =>
                group.people.map((trainer) => ({
                  value: trainer.id,
                  label: `${group.position} · ${storeNumber ? trainer.name : `${trainer.storeNumber} · ${trainer.name}`}`,
                })),
              ),
            ]}
          />
        ) : null}
        {lockedType ? null : (
          <FilterSelect
            label="Type"
            name="type"
            value={type}
            basePath={path}
            query={current}
            options={typeOptions}
          />
        )}
        <FilterSelect
          label="List"
          name="tab"
          value={tab === "overdue" || tab === "done" ? tab : "scheduled"}
          basePath={path}
          query={current}
          options={[
            { value: "scheduled", label: "Scheduled" },
            { value: "overdue", label: "Overdue" },
            { value: "done", label: "Completed" },
          ]}
        />
      </div>
      {window.range === "custom" ? (
        <form action={path} className="mt-3 flex flex-wrap items-end gap-2">
          {storeNumber ? <input type="hidden" name="store" value={storeNumber} /> : null}
          {trainerId ? <input type="hidden" name="trainer" value={trainerId} /> : null}
          {query ? <input type="hidden" name="q" value={query} /> : null}
          {type && type !== "all" ? <input type="hidden" name="type" value={type} /> : null}
          <input type="hidden" name="tab" value={tab} />
          <input type="hidden" name="range" value="custom" />
          <label className="text-sm font-semibold">
            From
            <input className="mt-1 block min-h-11 rounded-2xl border border-line bg-white px-3" type="date" name="from" defaultValue={window.start} required />
          </label>
          <label className="text-sm font-semibold">
            To
            <input className="mt-1 block min-h-11 rounded-2xl border border-line bg-white px-3" type="date" name="to" defaultValue={window.end} required />
          </label>
          <button className="min-h-11 rounded-full bg-bark px-4 text-sm font-semibold text-white" type="submit">
            Apply
          </button>
        </form>
      ) : null}

      <div className="mt-5 flex items-center justify-between">
        <h2 className="font-display text-3xl">{formatMonth(data.month)}</h2>
        <div className="flex gap-2">
          <Link className="rounded-full border border-line bg-card px-3 py-2 text-sm font-semibold" href={withParams(path, current, { month: shiftMonth(data.month, -1), date: null })}>
            Previous
          </Link>
          <Link className="rounded-full border border-line bg-card px-3 py-2 text-sm font-semibold" href={withParams(path, current, { month: shiftMonth(data.month, 1), date: null })}>
            Next
          </Link>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs font-semibold text-ink/50">
        {WEEKDAYS.map((day) => (
          <div key={day}>{day}</div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {cells.map((iso, index) => {
          if (!iso) return <div key={`empty-${index}`} className="min-h-14" />;
          const count = counts.get(iso) ?? 0;
          const isToday = iso === data.today;
          const isSelected = iso === selected;
          const dayOverdue = monthSessions.some((session) => session.date === iso && session.overdue);
          return (
            <Link
              key={iso}
              href={withParams(path, current, { date: iso, range: "custom", from: iso, to: iso })}
              className={`flex min-h-14 flex-col items-center justify-center rounded-2xl border text-sm ${
                isSelected ? "border-bark bg-bark text-white" : isToday ? "border-green-300 bg-green-100" : dayOverdue ? "border-red-300 bg-red-100" : "border-line bg-card"
              }`}
            >
              <span className="font-semibold">{Number(iso.slice(-2))}</span>
              {count > 0 ? <span className={`text-[11px] ${isSelected ? "text-sun" : "text-ink/60"}`}>{count}</span> : null}
            </Link>
          );
        })}
      </div>

      <section className="mt-6">
        {tab === "overdue" ? (
          <p className="text-sm text-ink/60">Dated before today and not completed. The date menu does not change this list.</p>
        ) : (
          <p className="text-sm text-ink/60">
            {formatShortDate(window.start)}
            {window.start === window.end ? "" : ` – ${formatShortDate(window.end)}`} · Eastern Time
          </p>
        )}
        <h2 className="mt-4 font-display text-2xl">
          {tab === "overdue" ? "Overdue" : tab === "done" ? "Completed" : "Scheduled"}
        </h2>
        {lockedType ? (
          <ScheduleGroups sessions={listedSessions} empty={listEmpty} />
        ) : (
          <ScheduleTypeSections sessions={listedSessions} empty={listEmpty} />
        )}
      </section>
    </div>
  );
}

