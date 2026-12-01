import Link from "next/link";
import { Suspense } from "react";
import { addSecondPathAction } from "@/app/actions";
import { TraineeSearch } from "@/components/trainee-search";
import { CollapsibleSections } from "@/components/collapsible-sections";
import { InactiveToggle } from "@/components/inactive-toggle";
import { Flag, PageHeader } from "@/components/ui";
import { languageName } from "@/lib/constants";
import { access, allows } from "@/lib/access";
import { getDashboard } from "@/lib/data";
import { one, storeLabel, withParams } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = { title: "Trainees" };

export default async function TraineesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const list = one(params.list) || "progress";
  const query = one(params.q);
  const who = await access();
  const showInactive = who.role === "admin" && one(params.inactive) === "1";
  const data = await getDashboard({ status: "all", query, showInactive });
  const completed = (row: (typeof data.rows)[number]) => row.scheduleComplete && row.rosterActive;
  const rows = data.rows.filter((row) => {
    if (list === "all") return true;
    if (list === "done") return completed(row);
    return !row.scheduleComplete;
  });
  const groups = data.stores.map((store) => ({
    store,
    rows: rows.filter((row) => row.storeNumber === store.number),
  }));
  const counts = {
    progress: data.rows.filter((row) => !row.scheduleComplete).length,
    done: data.rows.filter((row) => completed(row)).length,
    all: data.rows.length,
  };

  return (
    <div>
      <PageHeader
        kicker="Roster"
        title="Trainees"
        description="In progress is anyone who has not finished Foundation plus every path they have. Completed means those sections are all done and the person is still active on the roster."
        actions={
          <div className="flex flex-wrap gap-2">
            {allows(who, "sign_off") ? (
              <Link href="/trainees/sign-off" className="inline-flex min-h-11 items-center rounded-full border border-brick px-4 text-sm font-semibold text-brick">
                Bulk Sign-Off
              </Link>
            ) : null}
            {data.canManageTrainees ? (
              <Link href="/trainees/new" className="inline-flex min-h-11 items-center rounded-full bg-brick px-4 text-sm font-semibold text-white">
                Add Trainee
              </Link>
            ) : null}
          </div>
        }
      />
      <div className="mb-3">
        <InactiveToggle admin={who.role === "admin"} on={showInactive} path="/trainees" query={{ q: query, list: list === "progress" ? "" : list }} />
      </div>
      <div className="mb-4 max-w-xs">
        <Suspense fallback={null}>
          <TraineeSearch />
        </Suspense>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {(
          [
            ["progress", `In progress ${counts.progress}`],
            ["done", `Completed ${counts.done}`],
            ["all", `All ${counts.all}`],
          ] as const
        ).map(([value, label]) => (
          <Link
            key={value}
            href={withParams("/trainees", { q: query }, { list: value === "progress" ? null : value })}
            className={`inline-flex min-h-10 items-center rounded-full border px-3 text-sm font-semibold ${
              list === value ? "border-bark bg-bark text-white" : "border-line bg-card"
            }`}
          >
            {label}
          </Link>
        ))}
      </div>
      <CollapsibleSections
        sections={groups.map(({ store, rows }) => ({
          id: store.id,
          title: storeLabel(store.number),
          count: `${rows.length} trainee${rows.length === 1 ? "" : "s"}`,
          body: (
            <>
              {store.gmNames.length > 0 ? (
                <p className="mb-2 text-sm text-ink/60">GM {store.gmNames.join(", ")}</p>
              ) : (
                <p className="mb-2 text-sm text-ink/60">No GM listed yet.</p>
              )}
              <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
              {rows.length === 0 ? (
                <li className="px-4 py-3 text-sm text-ink/60">No trainees at this restaurant.</li>
              ) : (
                rows.map((row) => {
                  const otherPath = row.firstPathComplete && !row.secondPath && row.path
                    ? row.path === "SERVICE"
                      ? "Production"
                      : "Service"
                    : null;
                  return (
                  <li key={row.id} className="flex items-center gap-3 px-4 py-3">
                    <Link href={`/trainees/${row.id}`} className="flex min-w-0 flex-1 items-center justify-between gap-3 hover:text-brick">
                      <span className="min-w-0">
                        <span className="font-semibold">{row.name}</span>
                        <span className="ml-2 text-sm text-ink/60">
                          {languageName(row.language)} · {row.pathLabel}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-sm">
                        {row.status === "PAUSED" ? <Flag kind="paused">Paused</Flag> : null}
                        {row.status === "COMPLETED" ? <Flag kind="done">Done</Flag> : null}
                        {row.progress.percent}%
                      </span>
                    </Link>
                    {data.canPaths && otherPath ? (
                      <form action={addSecondPathAction}>
                        <input type="hidden" name="id" value={row.id} />
                        <button className="inline-flex min-h-10 shrink-0 items-center rounded-full border border-brick px-3 text-sm font-semibold text-brick" type="submit">
                          Start {otherPath} Path
                        </button>
                      </form>
                    ) : null}
                  </li>
                  );
                })
              )}
            </ul>
            </>
          ),
        }))}
      />
    </div>
  );
}
