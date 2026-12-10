import Link from "next/link";
import { redirect } from "next/navigation";
import { AddTrainerForm } from "@/components/add-trainer-form";
import { ChoiceMenu } from "@/components/choice-menu";
import { AdminNav } from "@/components/admin-nav";
import { RosterPeople } from "@/components/roster-people";
import { Flash, PageHeader, ghostButton, primaryButton } from "@/components/ui";
import { DEVELOPMENT_POSITIONS, TRAINER_MANAGER_LABEL, TRAINER_POSITION_ORDER, canonicalTrainerPosition } from "@/lib/constants";
import { access, allows, seesStoreId } from "@/lib/access";
import { syncTrainersFromEmployeeRoster } from "@/lib/development";
import { getRosterPage } from "@/lib/data";
import { one } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = { title: "Trainer / Manager" };

export default async function RosterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const who = await access();
  if (!allows(who, "roster_import")) redirect("/");
  const canManage = allows(who, "edit_development") && allows(who, "roster_import");
  if (canManage) await syncTrainersFromEmployeeRoster();
  const roster = await getRosterPage();
  const storeChoices = roster.stores.filter((store) => seesStoreId(who, store.id));
  const storeFilter = one(params.store);
  const positionChoicesOnRoster = [...new Set(storeChoices.flatMap((store) => [...store.trainers, ...store.removed].map((person) => person.position)).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "en", { sensitivity: "base" }),
  );
  const requestedPosition = one(params.position);
  const positionFilter = positionChoicesOnRoster.includes(requestedPosition) || DEVELOPMENT_POSITIONS.some((choice) => choice.value === requestedPosition) ? requestedPosition : "";
  const matchesPosition = (position: string) =>
    !positionFilter || position === positionFilter || canonicalTrainerPosition(position) === positionFilter;
  const listed = storeChoices
    .filter((store) => !storeFilter || storeFilter === "all" || store.number === storeFilter)
    .map((store) => ({
      ...store,
      trainers: store.trainers.filter((person) => matchesPosition(person.position)),
      removed: store.removed.filter((person) => matchesPosition(person.position)),
    }))
    .filter((store) => !positionFilter || store.trainers.length > 0 || store.removed.length > 0);

  return (
    <div>
      <AdminNav current="/admin/roster" />
      <PageHeader
        kicker="Admin"
        title={TRAINER_MANAGER_LABEL.en}
        description={`${TRAINER_MANAGER_LABEL.es}. Add a person to a restaurant roster. They become a qualified trainer and show on the Development Board. Remove hides them and keeps past weeks.`}
        actions={
          <Link className={ghostButton} href="/development">
            Open Development Board
          </Link>
        }
      />
      <Flash
        error={one(params.error)}
        notice={
          one(params.saved) === "added"
            ? "Trainer added."
            : one(params.saved) === "name-restored"
              ? "Restored."
            : one(params.saved) === "removed"
              ? "Trainer removed. Past weeks stay."
              : one(params.saved) === "restored"
                ? "Trainer restored."
                : ""
        }
      />
      {canManage ? <AddTrainerForm stores={storeChoices} filterStore={storeFilter} filterPosition={positionFilter} /> : null}
      <form action="/admin/roster" className="mb-4 flex flex-wrap items-end gap-3">
        <ChoiceMenu
          label="Store"
          name="store"
          defaultValue={storeFilter || "all"}
          options={[{ value: "all", label: "All · Todos" }, ...storeChoices.map((store) => ({ value: store.number, label: store.number }))]}
        />
        <ChoiceMenu
          label="Position"
          name="position"
          defaultValue={positionFilter || "all"}
          options={[{ value: "all", label: "All · Todos" }, ...positionChoicesOnRoster.map((position) => ({ value: position, label: position }))]}
        />
        <button className={primaryButton} type="submit">
          Apply
        </button>
      </form>
      <p className="mb-4 text-sm text-ink/70">
        Position order is fixed in one setting: {TRAINER_POSITION_ORDER.join(", ")}. Names sort alphabetically inside each position.
        Added Automatically from the Roster by Position.
      </p>
      {listed.length === 0 ? (
        <p className="text-sm text-ink/70">No one matches these filters.</p>
      ) : (
        <RosterPeople stores={listed} canManage={canManage} filterStore={storeFilter} filterPosition={positionFilter} />
      )}
      <p className="mt-6 text-sm">
        <Link href="/admin" className="font-semibold text-campus">
          Back to restaurants and people
        </Link>
      </p>
    </div>
  );
}
