import { redirect } from "next/navigation";
import { activateEmployeeAction, addEmployeeAction, deactivateEmployeeAction, dismissRosterCorrectionsAction, importEmployeesAction, updateEmployeeAction } from "@/app/actions";
import { AdminNav } from "@/components/admin-nav";
import { CollapsibleSections } from "@/components/collapsible-sections";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { EmployeeNameField } from "@/components/employee-name-field";
import { ChoiceMenu } from "@/components/choice-menu";
import { PositionSelect } from "@/components/position-select";
import { Flash, PageHeader, fieldClass, ghostButton, primaryButton } from "@/components/ui";
import { access, canOpenAdmin, canViewEmployeeRoster, isFullAdmin } from "@/lib/access";
import { employeeOnRosterList, listEmployees, positionChoices, recentRosterNotes, rosterList, rosterListParam } from "@/lib/employees";
import { listStoreChoices } from "@/lib/data";
import { one, storeLabel } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = { title: "Employee Roster" };

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const who = await access();
  if (!canViewEmployeeRoster(who)) redirect("/");
  const canEdit = isFullAdmin(who);
  const params = await searchParams;
  const [people, stores, positions, notes] = await Promise.all([
    listEmployees(),
    listStoreChoices(),
    canEdit ? positionChoices() : Promise.resolve([]),
    canEdit ? recentRosterNotes() : Promise.resolve([]),
  ]);
  const storeFilter = one(params.store);
  const positionFilter = one(params.position);
  const query = one(params.q).trim().toLowerCase();
  const list = rosterList(one(params.inactive));
  const inactiveValue = rosterListParam(list);
  const filterPositions = [...new Set(people.map((person) => person.position).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "en", { sensitivity: "base" }),
  );
  const shown = people.filter((person) => {
    if (!employeeOnRosterList(person.active, list)) return false;
    if (storeFilter && storeFilter !== "all" && person.store.number !== storeFilter) return false;
    if (positionFilter && positionFilter !== "all" && person.position !== positionFilter) return false;
    if (query && !person.name.toLowerCase().includes(query)) return false;
    return true;
  });
  const groups = stores
    .map((store) => ({ store, people: shown.filter((person) => person.storeId === store.id) }))
    .filter((group) => group.people.length > 0);

  return (
    <div>
      {canOpenAdmin(who) ? <AdminNav current="/admin/employees" /> : null}
      <PageHeader
        kicker={canEdit ? "Admin" : "Roster"}
        title="Employee Roster"
        description={
          canEdit
            ? "Inactive employees stay saved, including training under their name. They stay off the board, trainees, schedule, reports, development, and sign-off. People can show Active, Active and Inactive, or Only Inactive."
            : "The employees at the restaurants you can open. This list is read only. An Owner or Admin changes it."
        }
      />
      <Flash
        error={one(params.error)}
        notice={
          one(params.notice) ||
          (one(params.saved) === "added"
            ? "Employee added."
            : one(params.saved) === "saved"
              ? "Employee saved."
              : one(params.saved) === "inactive"
                ? "Employee marked inactive."
                : one(params.saved) === "active"
                  ? "Employee marked active."
                  : "")
        }
      />
      <form action="/admin/employees" className="mb-4 flex flex-wrap items-end gap-3">
        <ChoiceMenu
          label="Store"
          name="store"
          defaultValue={storeFilter || "all"}
          options={[{ value: "all", label: "All" }, ...stores.map((store) => ({ value: store.number, label: store.number }))]}
        />
        <ChoiceMenu
          label="Position"
          name="position"
          defaultValue={positionFilter || "all"}
          options={[{ value: "all", label: "All" }, ...filterPositions.map((position) => ({ value: position, label: position }))]}
        />
        <label className="text-sm font-semibold">
          Name
          <input className={`${fieldClass} mt-1`} name="q" defaultValue={one(params.q)} placeholder="Search" />
        </label>
        <ChoiceMenu
          label="People"
          name="inactive"
          defaultValue={inactiveValue || "active"}
          options={[
            { value: "active", label: "Active" },
            { value: "1", label: "Active and Inactive" },
            { value: "only", label: "Only Inactive" },
          ]}
        />
        <button className={primaryButton} type="submit">
          Apply
        </button>
      </form>
      {canEdit ? (
      <form action={addEmployeeAction} className="mb-6 rounded-3xl border border-line bg-card p-4">
        <h2 className="font-display text-2xl">Add Employee</h2>
        <input type="hidden" name="returnStore" value={storeFilter} />
        <input type="hidden" name="returnPosition" value={positionFilter} />
        <input type="hidden" name="returnQ" value={one(params.q)} />
        {inactiveValue ? <input type="hidden" name="inactive" value={inactiveValue} /> : null}
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <ChoiceMenu
            label="Store"
            name="storeId"
            required
            defaultValue={stores[0]?.id ?? ""}
            options={stores.map((store) => ({ value: store.id, label: store.number }))}
          />
          <EmployeeNameField storeField="storeId" />
          <PositionSelect name="position" positions={positions} required />
          <button className={primaryButton} type="submit">
            Save Employee
          </button>
        </div>
      </form>
      ) : null}
      {canEdit ? (
      <details className="mb-6 rounded-3xl border border-line bg-card p-4">
        <summary className="disclosure font-semibold">Import CSV</summary>
        <p className="mt-2 text-sm text-ink/70">
          Columns: Store (or Location), Name (or First Name and Last Name), and Position or Primary Job Title Code Description. A missing position column is rejected. A blank cell does not erase a saved title.
        </p>
        <form action={importEmployeesAction} className="mt-3 flex flex-wrap items-end gap-3">
          <input type="hidden" name="returnStore" value={storeFilter} />
          <input type="hidden" name="returnPosition" value={positionFilter} />
          <input type="hidden" name="returnQ" value={one(params.q)} />
          {inactiveValue ? <input type="hidden" name="inactive" value={inactiveValue} /> : null}
          <input className="text-sm" type="file" name="file" accept=".csv,text/csv" required />
          <button className={primaryButton} type="submit">
            Import
          </button>
        </form>
      </details>
      ) : null}
      {canEdit && notes.length ? (
        <section className="mb-6 rounded-3xl border border-line bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl">Recent Roster Corrections</h2>
            <form action={dismissRosterCorrectionsAction}>
              <input type="hidden" name="returnStore" value={storeFilter} />
              <input type="hidden" name="returnPosition" value={positionFilter} />
              <input type="hidden" name="returnQ" value={one(params.q)} />
              {inactiveValue ? <input type="hidden" name="inactive" value={inactiveValue} /> : null}
              <button className={ghostButton} type="submit">
                Dismiss
              </button>
            </form>
          </div>
          <ul className="mt-2 space-y-1 text-sm">
            {notes.map((note) => (
              <li key={note.id}>
                {note.storeNumber}: {note.kind} {note.fromName}
                {note.note.startsWith("ambiguous") ? ` skipped, more than one match (${note.note.replace("ambiguous: ", "")})` : ` → ${note.toName}${note.position ? `, ${note.position}` : ""}`}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {groups.length === 0 ? (
        <p className="text-sm text-ink/70">No employees match.</p>
      ) : (
        <CollapsibleSections
          sections={groups.map((group) => ({
            id: group.store.id,
            title: storeLabel(group.store.number),
            count: `${group.people.length} ${group.people.length === 1 ? "Employee" : "Employees"}`,
            body: (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line text-left">
                    <th className="py-2 pr-3 font-semibold">Store</th>
                    <th className="py-2 pr-3 font-semibold">Name</th>
                    <th className="py-2 pr-3 font-semibold">Position</th>
                    {canEdit ? <th className="py-2 font-semibold"> </th> : null}
                  </tr>
                </thead>
                <tbody>
                  {group.people.map((person) => (
                    <tr key={person.id} className="border-b border-line/70">
                      <td className="py-2 pr-3 align-top">{person.store.number}</td>
                      <td className="py-2 pr-3 align-top">
                        {canEdit ? (
                          <form id={`employee-${person.id}`} action={updateEmployeeAction} className="flex flex-wrap gap-2">
                            <input type="hidden" name="id" value={person.id} />
                            <input type="hidden" name="storeId" value={person.storeId} />
                            <input type="hidden" name="returnStore" value={storeFilter} />
                            <input type="hidden" name="returnPosition" value={positionFilter} />
                            <input type="hidden" name="returnQ" value={one(params.q)} />
                            {inactiveValue ? <input type="hidden" name="inactive" value={inactiveValue} /> : null}
                            <input className={fieldClass} name="name" defaultValue={person.name} required />
                          </form>
                        ) : (
                          <span>{person.name}</span>
                        )}
                        {person.active ? "" : <span className="ml-2 text-xs font-semibold text-ink/50">Inactive</span>}
                      </td>
                      <td className="py-2 pr-3 align-top">
                        {canEdit ? (
                          <PositionSelect name="position" positions={positions} defaultValue={person.position} form={`employee-${person.id}`} required />
                        ) : (
                          person.position
                        )}
                      </td>
                      {canEdit ? (
                      <td className="py-2 align-top">
                        <div className="flex flex-wrap gap-2">
                          <button className={ghostButton} type="submit" form={`employee-${person.id}`}>
                            Save
                          </button>
                          {person.active ? (
                            <ConfirmSubmit action={deactivateEmployeeAction} message={`Deactivate ${person.name}? Past training stays.`}>
                              <input type="hidden" name="id" value={person.id} />
                              <input type="hidden" name="returnStore" value={storeFilter} />
                              <input type="hidden" name="returnPosition" value={positionFilter} />
                              <input type="hidden" name="returnQ" value={one(params.q)} />
                              {inactiveValue ? <input type="hidden" name="inactive" value={inactiveValue} /> : null}
                              <button className={ghostButton} type="submit">
                                Deactivate
                              </button>
                            </ConfirmSubmit>
                          ) : (
                            <ConfirmSubmit action={activateEmployeeAction} message={`Activate ${person.name}? Their saved training shows again.`}>
                              <input type="hidden" name="id" value={person.id} />
                              <input type="hidden" name="returnStore" value={storeFilter} />
                              <input type="hidden" name="returnPosition" value={positionFilter} />
                              <input type="hidden" name="returnQ" value={one(params.q)} />
                              {inactiveValue ? <input type="hidden" name="inactive" value={inactiveValue} /> : null}
                              <button className={ghostButton} type="submit">
                                Activate
                              </button>
                            </ConfirmSubmit>
                          )}
                        </div>
                      </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            ),
          }))}
        />
      )}
    </div>
  );
}
