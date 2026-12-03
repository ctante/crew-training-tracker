import Link from "next/link";
import { redirect } from "next/navigation";
import { copyDevelopmentAction, importDevelopmentAction } from "@/app/actions";
import { DevelopmentBoard } from "@/components/development-board";
import { PrintButton } from "@/components/print-button";
import { Flash, PageHeader, fieldClass, ghostButton, primaryButton } from "@/components/ui";
import { getDevelopment } from "@/lib/development";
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
  if (!requestedDate && data.date !== data.current) {
    redirect(withParams("/development", { store: data.store, position: data.position, q: data.query }, { date: data.date }));
  }
  const showEveryone = one(params.people) === "all";
  const query = { date: data.date, store: data.store, position: data.position, people: showEveryone ? "all" : "", q: data.query };

  return (
    <div>
      <PageHeader
        kicker="Development"
        title={data.label}
        description="This view lists people who have work on the selected date. If today is empty, it opens the latest date that has work. Edit lists the whole roster. Add work records hours or a development activity for that date."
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
              : one(params.saved) === "removed"
              ? "Person removed from the roster. Past dates stay."
              : one(params.saved)
                ? "Development date saved."
                : one(params.notice)
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Link className={ghostButton} href={withParams("/development", query, { date: data.previous })}>
          Previous day
        </Link>
        <Link className={ghostButton} href={withParams("/development", query, { date: data.current })}>
          Today
        </Link>
        <Link className={ghostButton} href={withParams("/development", query, { date: data.next })}>
          Next day
        </Link>
      </div>
      <form action="/development" className="mb-4 flex flex-wrap items-end gap-3 print:hidden">
        <label className="text-sm font-semibold">
          Date
          <input className={`${fieldClass} mt-1`} type="date" name="date" defaultValue={data.date} required />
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
            <input type="hidden" name="date" value={data.date} />
            <input type="hidden" name="store" value={data.store} />
            <input type="hidden" name="position" value={data.position} />
            <input type="hidden" name="stores" value={data.sections.map((store) => store.number).join(",")} />
            <button className={ghostButton} type="submit">
              Copy previous day
            </button>
          </form>
          <p className="text-sm text-ink/60">Copy previous day replaces this date’s hours, activities, and comments.</p>
        </div>
      ) : (
        <p className="mb-4 text-sm text-ink/60 print:hidden">You can view this date. An admin edits hours and comments.</p>
      )}
      <DevelopmentBoard
        sections={data.sections}
        canEdit={data.canEdit}
        canManageRoster={data.canManageRoster}
        tasks={data.tasks}
        week={data.date}
        store={data.store}
        position={data.position}
        storeChoices={data.storeChoices}
        roster={data.roster}
        weekChoices={data.weekChoices}
        currentWeek={data.current}
        positions={positions}
        showEveryone={showEveryone}
        everyoneHref={withParams("/development", query, { people: "all" })}
        workHref={withParams("/development", query, { people: "" })}
      />
      {data.canEdit ? (
        <details className="mt-6 rounded-3xl border border-line bg-card p-4 print:hidden">
          <summary className="cursor-pointer font-semibold">Import a development CSV</summary>
          <p className="mt-2 text-sm text-ink/70">
            Columns: Employee, Restaurant, Position, Date, Training Hours Needed, Development Activity, Comments. A blank Date uses the date shown above.
            Names must already be on that restaurant’s roster. Use this when promoting a sheet onto the live site later.
          </p>
          <form action={importDevelopmentAction} className="mt-3 flex flex-wrap items-end gap-3">
            <input type="hidden" name="date" value={data.date} />
            <input type="hidden" name="store" value={data.store} />
            <input type="hidden" name="position" value={data.position} />
            <label className="text-sm font-semibold">
              CSV file
              <input className="mt-1 block text-sm" type="file" name="file" accept=".csv,text/csv" required />
            </label>
            <button className={primaryButton} type="submit">
              Import into this date
            </button>
          </form>
        </details>
      ) : null}
    </div>
  );
}
