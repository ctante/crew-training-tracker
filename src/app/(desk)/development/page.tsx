import Link from "next/link";
import { redirect } from "next/navigation";
import { copyDevelopmentAction, importDevelopmentAction } from "@/app/actions";
import { DevelopmentBoard } from "@/components/development-board";
import { PrintButton } from "@/components/print-button";
import { Flash, PageHeader, fieldClass, ghostButton, primaryButton } from "@/components/ui";
import { getDevelopment, mondayOf } from "@/lib/development";
import { positionChoices } from "@/lib/employees";
import { one, withParams } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = { title: "Development" };

export default async function DevelopmentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const requestedDate = one(params.date) || one(params.week);
  const positions = await positionChoices();
  const data = await getDevelopment({
    date: requestedDate,
    store: one(params.store),
    position: one(params.position),
    query: one(params.q),
  });
  if (!requestedDate || mondayOf(requestedDate) !== data.weekStart) {
    redirect(withParams("/development", { store: data.store, position: data.position, q: data.query }, { date: data.weekStart }));
  }
  const showEveryone = one(params.people) === "all";
  const query = { date: data.weekStart, store: data.store, position: data.position, people: showEveryone ? "all" : "", q: data.query };
  const defaultDate = data.current >= data.weekStart && data.current <= data.weekEnd ? data.current : data.weekStart;

  return (
    <div>
      <PageHeader
        kicker="Development"
        title={data.label}
        description="This view lists work for every day in the week. If this week is empty, it opens the latest week that has work. Each entry keeps its own date. Edit lists the whole roster."
        actions={
          <div className="print:hidden">
            <PrintButton />
          </div>
        }
      />
      <Flash
        error={one(params.error)}
        notice={
          one(params.saved) === "restored"
            ? "Person restored to the roster."
            : one(params.saved) === "person"
              ? "Person saved."
              : one(params.saved) === "weeks"
                ? `Work saved for ${one(params.count) || "several"} dates.`
              : one(params.saved) === "work"
              ? "Work saved for this date."
              : one(params.saved) === "updated"
                ? "Activity updated."
                : one(params.saved) === "deleted"
                  ? "Activity deleted."
              : one(params.saved) === "removed"
              ? "Person removed from the roster. Past dates stay."
              : one(params.saved)
                ? "Development date saved."
                : one(params.notice)
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Link className={ghostButton} href={withParams("/development", query, { date: data.previous })}>
          Previous Week
        </Link>
        <Link className={ghostButton} href={withParams("/development", query, { date: data.currentWeek })}>
          This Week
        </Link>
        <Link className={ghostButton} href={withParams("/development", query, { date: data.next })}>
          Next Week
        </Link>
      </div>
      <form action="/development" className="mb-4 flex flex-wrap items-end gap-3 print:hidden">
        <label className="text-sm font-semibold">
          Date
          <input className={`${fieldClass} mt-1`} type="date" name="date" defaultValue={data.weekStart} required />
        </label>
        {data.canChooseStores ? (
          <label className="text-sm font-semibold">
            Restaurant
            <select className={`${fieldClass} mt-1`} name="store" defaultValue={data.store || "all"}>
              <option value="all">All</option>
              {data.stores.map((number) => (
                <option key={number} value={number}>
                  {number}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="text-sm font-semibold">
          Person
          <input className={`${fieldClass} mt-1`} name="q" defaultValue={data.query} placeholder="Name contains" />
        </label>
        <label className="text-sm font-semibold">
          Position
          <select className={`${fieldClass} mt-1`} name="position" defaultValue={data.position || "all"}>
            <option value="all">All positions</option>
            {data.positionOptions.map((position) => (
              <option key={position} value={position}>
                {position}
              </option>
            ))}
          </select>
        </label>
        <button className={primaryButton} type="submit">
          Apply
        </button>
      </form>
      {data.canEdit ? (
        <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
          <form action={copyDevelopmentAction}>
            <input type="hidden" name="date" value={data.weekStart} />
            <input type="hidden" name="store" value={data.store} />
            <input type="hidden" name="position" value={data.position} />
            <input type="hidden" name="stores" value={data.sections.map((store) => store.number).join(",")} />
            <button className={ghostButton} type="submit">
              Copy previous week
            </button>
          </form>
          <p className="text-sm text-ink/60">Copy previous week replaces this week. Each entry moves forward 7 days.</p>
        </div>
      ) : (
        <p className="mb-4 text-sm text-ink/60 print:hidden">You can view this week. An admin edits hours and comments.</p>
      )}
      <DevelopmentBoard
        sections={data.sections}
        canEdit={data.canEdit}
        canManageRoster={data.canManageRoster}
        tasks={data.tasks}
        week={data.weekStart}
        defaultDate={defaultDate}
        store={data.store}
        position={data.position}
        storeChoices={data.storeChoices}
        roster={data.roster}
        positions={positions}
        showEveryone={showEveryone}
        everyoneHref={withParams("/development", query, { people: "all" })}
        workHref={withParams("/development", query, { people: "" })}
      />
      {data.canEdit ? (
        <details className="mt-6 rounded-3xl border border-line bg-card p-4 print:hidden">
          <summary className="disclosure font-semibold">Import a development CSV</summary>
          <p className="mt-2 text-sm text-ink/70">
            Columns: Employee, Restaurant, Position, Date, Training Hours Needed, Development Activity, Comments. A blank Date uses the Monday of the week shown above.
            Names must already be on that restaurant’s roster. Use this when promoting a sheet onto the live site later.
          </p>
          <form action={importDevelopmentAction} className="mt-3 flex flex-wrap items-end gap-3">
            <input type="hidden" name="date" value={data.weekStart} />
            <input type="hidden" name="store" value={data.store} />
            <input type="hidden" name="position" value={data.position} />
            <label className="text-sm font-semibold">
              CSV file
              <input className="mt-1 block text-sm" type="file" name="file" accept=".csv,text/csv" required />
            </label>
            <button className={primaryButton} type="submit">
              Import into this week
            </button>
          </form>
        </details>
      ) : null}
    </div>
  );
}
