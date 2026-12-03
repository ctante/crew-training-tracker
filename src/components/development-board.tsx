"use client";

import { useState } from "react";
import {
  addDevelopmentWorkAction,
  deactivateDevelopmentPersonAction,
  deleteDevelopmentEntryAction,
  restoreDevelopmentPersonAction,
  saveDevelopmentAction,
  updateDevelopmentEntryAction,
  updateDevelopmentPersonAction,
} from "@/app/actions";
import { fieldClass, ghostButton, primaryButton } from "@/components/ui";
import { Disclosure } from "@/components/disclosure";
import { MAPPED_POSITIONS } from "@/lib/constants";
import { DEVELOPMENT_ACTIVITY, HOUR_CHOICES, developmentDayHeading, developmentHours, formatHourTotal, type DevelopmentPerson, type DevelopmentStoreWeek } from "@/lib/development-hours";

type StoreChoice = { id: string; number: string };
type RosterPerson = { id: string; name: string; storeId: string; storeNumber: string; position: string };

export function DevelopmentBoard({
  sections,
  canEdit,
  canManageRoster,
  tasks,
  week,
  defaultDate,
  store,
  position,
  storeChoices,
  roster,
  positions = [...MAPPED_POSITIONS],
  showEveryone,
  everyoneHref,
  workHref,
}: {
  sections: DevelopmentStoreWeek[];
  canEdit: boolean;
  canManageRoster: boolean;
  tasks: string[];
  week: string;
  defaultDate?: string;
  store: string;
  position: string;
  storeChoices: StoreChoice[];
  roster: RosterPerson[];
  positions?: string[];
  showEveryone: boolean;
  everyoneHref: string;
  workHref: string;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState(false);
  const [addingWork, setAddingWork] = useState(false);
  const [showRemoved, setShowRemoved] = useState(false);
  const defaultStore = storeChoices.find((choice) => choice.number === store)?.id ?? (storeChoices.length === 1 ? storeChoices[0].id : "");
  const [workStoreId, setWorkStoreId] = useState(defaultStore);
  const [nameQuery, setNameQuery] = useState("");
  const [repeats, setRepeats] = useState(false);
  const [editingEntry, setEditingEntry] = useState<string | null>(null);
  const [editStoreId, setEditStoreId] = useState(defaultStore);
  const showAll = canEdit && editing;
  const managePeople = showAll && canManageRoster;
  const nameQueryKey = nameQuery.trim().toLowerCase();
  const nameChoices = roster.filter(
    (person) => person.storeId === workStoreId && person.name.toLowerCase().includes(nameQueryKey),
  );

  function DayGroups({ people, storeId }: { people: DevelopmentPerson[]; storeId: string }) {
  const days = new Map<string, DevelopmentPerson[]>();
  for (const person of [...people].sort((left, right) => left.date.localeCompare(right.date) || left.name.localeCompare(right.name))) {
    days.set(person.date, [...(days.get(person.date) ?? []), person]);
  }
  if (days.size === 0) return <p className="mt-4 text-sm text-ink/60">No work on the days in this week.</p>;
  return (
    <div className="mt-4 space-y-4">
      {[...days.entries()].map(([iso, rows]) => (
        <section key={iso}>
          <h3 className="font-display text-2xl">{developmentDayHeading(iso)}</h3>
          <ul className="mt-2 space-y-2">
            {rows.map((person) => (
              <li key={person.rowKey} className="rounded-2xl bg-sun/40 px-3 py-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {person.name || "—"}
                      {person.position ? <span className="font-normal text-ink/70"> · {person.position}</span> : null}
                    </p>
                    <p className="text-sm text-ink/80">
                      {[person.hours ? `${person.hours} hours` : "", person.trainingNeeded, person.comments].filter(Boolean).join(" · ") || "—"}
                    </p>
                  </div>
                  {canEdit && person.entryId ? (
                    <div className="flex gap-2 print:hidden">
                      <button
                        className={ghostButton}
                        type="button"
                        onClick={() => {
                          setEditingEntry(person.entryId);
                          setEditStoreId(storeId);
                        }}
                      >
                        Edit
                      </button>
                      <button className={ghostButton} type="submit" form={`delete-${person.entryId}`}>
                        Delete
                      </button>
                    </div>
                  ) : null}
                </div>
                {canEdit && person.entryId && editingEntry === person.entryId ? (
                  <div className="mt-3 flex flex-wrap items-end gap-3 print:hidden">
                    <label className="text-sm font-semibold">
                      Date
                      <input className={`${fieldClass} mt-1`} type="date" name="date" form={`edit-${person.entryId}`} defaultValue={person.date || week} required />
                    </label>
                    <label className="text-sm font-semibold">
                      Restaurant
                      <select
                        className={`${fieldClass} mt-1`}
                        name="storeId"
                        form={`edit-${person.entryId}`}
                        value={editStoreId}
                        onChange={(event) => setEditStoreId(event.target.value)}
                      >
                        {storeChoices.map((choice) => (
                          <option key={choice.id} value={choice.id}>
                            {choice.number}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-sm font-semibold">
                      Trainer
                      <select className={`${fieldClass} mt-1`} name="staffId" form={`edit-${person.entryId}`} defaultValue={person.id} key={`${editStoreId}:${person.entryId}`}>
                        <option value="">—</option>
                        {roster
                          .filter((choice) => choice.storeId === editStoreId)
                          .map((choice) => (
                            <option key={choice.id} value={choice.id}>
                              {choice.name}
                              {choice.position ? ` · ${choice.position}` : ""}
                            </option>
                          ))}
                        {person.id && !roster.some((choice) => choice.id === person.id) ? (
                          <option value={person.id}>{person.name || "—"}</option>
                        ) : null}
                      </select>
                    </label>
                    <label className="text-sm font-semibold">
                      Hours
                      <select className={`${fieldClass} mt-1 w-28`} name="hours" form={`edit-${person.entryId}`} defaultValue={person.hours}>
                        <option value=""> </option>
                        {HOUR_CHOICES.map((choice) => (
                          <option key={choice} value={choice}>
                            {choice}
                          </option>
                        ))}
                        {person.hours && !HOUR_CHOICES.includes(person.hours) ? <option value={person.hours}>{person.hours}</option> : null}
                      </select>
                    </label>
                    <label className="text-sm font-semibold">
                      {DEVELOPMENT_ACTIVITY.en}
                      <select
                        className={`${fieldClass} mt-1`}
                        name="trainingNeeded"
                        form={`edit-${person.entryId}`}
                        defaultValue={tasks.includes(person.trainingNeeded) ? person.trainingNeeded : ""}
                      >
                        <option value=""> </option>
                        {tasks.map((task) => (
                          <option key={task} value={task}>
                            {task}
                          </option>
                        ))}
                        {person.trainingNeeded && !tasks.includes(person.trainingNeeded) ? (
                          <option value={person.trainingNeeded}>{person.trainingNeeded}</option>
                        ) : null}
                      </select>
                    </label>
                    <label className="min-w-48 text-sm font-semibold">
                      Comments
                      <input className={`${fieldClass} mt-1`} name="comments" form={`edit-${person.entryId}`} defaultValue={person.comments} />
                    </label>
                    <input type="hidden" name="id" value={person.entryId} form={`edit-${person.entryId}`} />
                    <input type="hidden" name="returnStore" value={store} form={`edit-${person.entryId}`} />
                    <input type="hidden" name="returnPosition" value={position} form={`edit-${person.entryId}`} />
                    <button className={primaryButton} type="submit" form={`edit-${person.entryId}`}>
                      Save
                    </button>
                    <button className={ghostButton} type="button" onClick={() => setEditingEntry(null)}>
                      Cancel
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function hasWork(person: DevelopmentStoreWeek["people"][number]) {
    return Boolean(person.hours.trim() || person.trainingNeeded.trim() || person.comments.trim());
  }

  function includePerson(person: DevelopmentStoreWeek["people"][number]) {
    if (showAll || showEveryone) return person.active || showRemoved;
    return hasWork(person);
  }

  const visible = sections
    .map((item) => {
      const people = item.people.filter(includePerson);
      return {
        ...item,
        people,
        hoursTotal: people.reduce((sum, person) => sum + developmentHours(person.hours), 0),
      };
    })
    .filter((item) => showAll || showEveryone || item.people.length > 0 || item.notes.trim());
  const anyPeople = visible.some((item) => item.people.length > 0);

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        {canEdit ? (
          <button className={ghostButton} type="button" onClick={() => setAddingWork((value) => !value)}>
            Add Work
          </button>
        ) : null}
      </div>
      {addingWork && canEdit ? (
        <form action={addDevelopmentWorkAction} className="mb-4 rounded-3xl border border-line bg-card p-4 print:hidden">
          <h2 className="font-display text-2xl">Add Work</h2>
          <p className="mt-1 text-sm text-ink/70">Records hours, a development activity, or a comment. Trainer is optional. A person can have more than one activity on the same date.</p>
          <input type="hidden" name="returnStore" value={store} />
          <input type="hidden" name="returnPosition" value={position} />
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="text-sm font-semibold">
              Date
              <input className={`${fieldClass} mt-1`} type="date" name="date" defaultValue={defaultDate || week} required />
            </label>
            <label className="text-sm font-semibold">
              Restaurant
              <select
                className={`${fieldClass} mt-1`}
                name="workStoreId"
                value={workStoreId}
                required
                onChange={(event) => {
                  setWorkStoreId(event.target.value);
                  setNameQuery("");
                }}
              >
                <option value="">Choose a Restaurant</option>
                {storeChoices.map((choice) => (
                  <option key={choice.id} value={choice.id}>
                    {choice.number}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              Trainer
              <input
                className={`${fieldClass} mt-1`}
                value={nameQuery}
                placeholder="Search name"
                aria-label="Search name"
                onChange={(event) => setNameQuery(event.target.value)}
                disabled={!workStoreId}
              />
              <select className={`${fieldClass} mt-1`} name="staffId" disabled={!workStoreId} key={`${workStoreId}:${nameQuery}`}>
                <option value="">—</option>
                {nameChoices.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.name}
                    {person.position ? ` · ${person.position}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              Hours
              <select className={`${fieldClass} mt-1 w-28`} name="hours" defaultValue="">
                <option value=""> </option>
                {HOUR_CHOICES.map((choice) => (
                  <option key={choice} value={choice}>
                    {choice}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              {DEVELOPMENT_ACTIVITY.en}
              <span className="mt-0.5 block text-xs font-normal text-ink/50">{DEVELOPMENT_ACTIVITY.es}</span>
              <select className={`${fieldClass} mt-1`} name="trainingNeeded" defaultValue="">
                <option value=""> </option>
                {tasks.map((task) => (
                  <option key={task} value={task}>
                    {task}
                  </option>
                ))}
              </select>
            </label>
            <label className="min-w-48 text-sm font-semibold">
              Comments
              <input className={`${fieldClass} mt-1`} name="comments" />
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input
                className="h-5 w-5 accent-brick"
                type="checkbox"
                name="repeat"
                value="1"
                checked={repeats}
                onChange={(event) => setRepeats(event.target.checked)}
              />
              Repeats Weekly
            </label>
            {repeats ? (
              <label className="text-sm font-semibold">
                Number of Weeks
                <input className={`${fieldClass} mt-1 w-28`} type="number" name="weeks" min={1} max={52} defaultValue={4} required />
              </label>
            ) : null}
            <button className={primaryButton} type="submit">
              Save Work
            </button>
            <button className={ghostButton} type="button" onClick={() => setAddingWork(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}
      <form action={saveDevelopmentAction}>
        <input type="hidden" name="date" value={week} />
        <input type="hidden" name="store" value={store} />
        <input type="hidden" name="position" value={position} />
        <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
          <button className={ghostButton} type="button" onClick={() => setOpen(Object.fromEntries(sections.map((item) => [item.id, true])))}>
            Expand All
          </button>
          <button className={ghostButton} type="button" onClick={() => setOpen(Object.fromEntries(sections.map((item) => [item.id, false])))}>
            Collapse All
          </button>
          {canEdit ? (
            <button className={editing ? primaryButton : ghostButton} type="button" onClick={() => setEditing((value) => !value)}>
              {editing ? "Finish editing" : "Edit"}
            </button>
          ) : null}
          {managePeople ? (
            <button className={showRemoved ? primaryButton : ghostButton} type="button" onClick={() => setShowRemoved((value) => !value)}>
              {showRemoved ? "Hide removed" : "Show removed"}
            </button>
          ) : null}
          {!showAll && !showEveryone ? (
            <a className={ghostButton} href={everyoneHref}>
              Show everyone
            </a>
          ) : null}
          {!showAll && showEveryone ? (
            <a className={ghostButton} href={workHref}>
              Show only people with work
            </a>
          ) : null}
        </div>
        {!anyPeople && !showAll && !showEveryone ? (
          <div className="mb-4 rounded-3xl border border-line bg-card p-4">
            <p className="text-sm text-ink/80">No work is assigned this week. The roster is still here.</p>
            <a className={`${primaryButton} mt-3`} href={everyoneHref}>
              Show everyone
            </a>
          </div>
        ) : null}
        {!anyPeople && (showAll || showEveryone) ? (
          <p className="mb-4 text-sm text-ink/70">No active people are on the roster for these restaurants.</p>
        ) : null}
        <div className="space-y-4">
          {visible.map((item) => {
            const expanded = open[item.id] === true;
            return (
              <section key={item.id} className="rounded-3xl border border-line bg-card print:break-inside-avoid print:border-0">
                <button
                  type="button"
                  className="flex w-full items-baseline justify-between gap-3 px-4 py-3 text-left"
                  aria-expanded={expanded}
                  onClick={() => setOpen((current) => ({ ...current, [item.id]: !expanded }))}
                >
                  <Disclosure open={expanded} className="font-display text-3xl">
                    {item.number}
                  </Disclosure>
                  <span className="text-sm font-semibold">
                    {new Set(item.people.map((person) => person.id)).size}{" "}
                    {new Set(item.people.map((person) => person.id)).size === 1 ? "person" : "people"} · {formatHourTotal(item.hoursTotal)} hours
                  </span>
                </button>
                <div className={expanded ? "px-4 pb-4" : "hidden px-4 pb-4 print:block"}>
                  <div className="text-sm">
                    <p className="font-semibold">Store Notes</p>
                    {showAll ? (
                      <textarea className={`${fieldClass} mt-1 min-h-20`} name={`notes:${item.id}`} defaultValue={item.notes} />
                    ) : (
                      <p className="mt-1 whitespace-pre-wrap text-ink/80">{item.notes || "None"}</p>
                    )}
                  </div>
                  {!showAll && !showEveryone ? (
                    <DayGroups people={item.people.filter(hasWork)} storeId={item.id} />
                  ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[48rem] border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-line text-left">
                          <th className="py-2 pr-3 font-semibold">Employee</th>
                          <th className="py-2 pr-3 font-semibold">Date</th>
                          <th className="py-2 pr-3 font-semibold">Position</th>
                          <th className="py-2 pr-3 font-semibold">Training Hours Needed</th>
                          <th className="py-2 pr-3 font-semibold">
                            {DEVELOPMENT_ACTIVITY.en}
                            <span className="mt-0.5 block text-xs font-normal text-ink/50">{DEVELOPMENT_ACTIVITY.es}</span>
                          </th>
                          <th className="py-2 pr-3 font-semibold">Comments</th>
                          {managePeople ? <th className="py-2 font-semibold print:hidden">Roster</th> : null}
                        </tr>
                      </thead>
                      <tbody>
                        {item.people.map((person, index) => {
                          const working = hasWork(person);
                          const editForm = `person-${person.id}`;
                          const removeForm = `remove-${person.id}`;
                          const restoreForm = `restore-${person.id}`;
                          const fieldId = person.entryId ? `entry:${person.entryId}` : `staff:${person.id}`;
                          const firstForPerson = item.people.findIndex((row) => row.id === person.id) === index;
                          return (
                            <tr key={person.rowKey} className={working ? "bg-sun/50" : undefined}>
                              <td className="py-2 pr-3 align-top font-semibold">
                                <span className={managePeople ? "hidden print:inline" : undefined}>
                                  {person.name || "—"}
                                  {person.active ? "" : " · Removed"}
                                </span>
                                {managePeople && firstForPerson ? (
                                  <div className="print:hidden">
                                    <input type="hidden" name="id" value={person.id} form={editForm} />
                                    <input type="hidden" name="date" value={week} form={editForm} />
                                    <input type="hidden" name="returnStore" value={store} form={editForm} />
                                    <input type="hidden" name="returnPosition" value={position} form={editForm} />
                                    <input
                                      className={fieldClass}
                                      name="name"
                                      form={editForm}
                                      defaultValue={person.name}
                                      aria-label={`Name for ${person.name}`}
                                      required
                                    />
                                    <label className="mt-2 block text-xs font-semibold">
                                      Store
                                      <select
                                        className={`${fieldClass} mt-1`}
                                        name="storeId"
                                        form={editForm}
                                        defaultValue={item.id}
                                        aria-label={`Store for ${person.name}`}
                                      >
                                        {storeChoices.map((choice) => (
                                          <option key={choice.id} value={choice.id}>
                                            {choice.number}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                    <div className="mt-2">
                                      <button className={ghostButton} type="submit" form={editForm}>
                                        Save person
                                      </button>
                                    </div>
                                  </div>
                                ) : null}
                              </td>
                              <td className="py-2 pr-3 align-top">
                                {showAll && person.entryId ? (
                                  <input className={fieldClass} type="date" name={`date:entry:${person.entryId}`} defaultValue={person.date || week} />
                                ) : person.entryId ? (
                                  person.date || week
                                ) : (
                                  ""
                                )}
                              </td>
                              <td className="py-2 pr-3 align-top">
                                <span className={managePeople ? "hidden print:inline" : undefined}>{person.position}</span>
                                {managePeople && firstForPerson ? (
                                  <select
                                    className={`${fieldClass} print:hidden`}
                                    name="position"
                                    form={editForm}
                                    defaultValue={positions.includes(person.position) ? person.position : positions[0] ?? "Crew Person"}
                                    aria-label={`Position for ${person.name}`}
                                    required
                                  >
                                    {[...new Set([person.position, ...positions].filter(Boolean))].map((choice) => (
                                      <option key={choice} value={choice}>
                                        {choice}
                                      </option>
                                    ))}
                                  </select>
                                ) : null}
                              </td>
                              <td className="py-2 pr-3 align-top">
                                {showAll ? (
                                  <select
                                    className={`${fieldClass} w-28`}
                                    name={`hours:${fieldId}`}
                                    defaultValue={person.hours}
                                    aria-label={`Hours for ${person.name}`}
                                  >
                                    <option value=""> </option>
                                    {HOUR_CHOICES.map((choice) => (
                                      <option key={choice} value={choice}>
                                        {choice}
                                      </option>
                                    ))}
                                    {person.hours && !HOUR_CHOICES.includes(person.hours) ? (
                                      <option value={person.hours}>{person.hours}</option>
                                    ) : null}
                                  </select>
                                ) : (
                                  person.hours
                                )}
                              </td>
                              <td className="py-2 pr-3 align-top">
                                {showAll ? (
                                  <select
                                    className={fieldClass}
                                    name={`training:${fieldId}`}
                                    defaultValue={tasks.includes(person.trainingNeeded) ? person.trainingNeeded : ""}
                                    aria-label={`${DEVELOPMENT_ACTIVITY.en} for ${person.name}`}
                                  >
                                    <option value=""> </option>
                                    {tasks.map((task) => (
                                      <option key={task} value={task}>
                                        {task}
                                      </option>
                                    ))}
                                    {person.trainingNeeded && !tasks.includes(person.trainingNeeded) ? (
                                      <option value={person.trainingNeeded}>{person.trainingNeeded}</option>
                                    ) : null}
                                  </select>
                                ) : (
                                  person.trainingNeeded
                                )}
                              </td>
                              <td className="py-2 align-top">
                                {showAll ? (
                                  <textarea
                                    className={`${fieldClass} min-h-16`}
                                    name={`comments:${fieldId}`}
                                    defaultValue={person.comments}
                                    aria-label={`Comments for ${person.name}`}
                                  />
                                ) : (
                                  <span className="whitespace-pre-wrap">{person.comments}</span>
                                )}
                              </td>
                              {managePeople && firstForPerson ? (
                                <td className="py-2 align-top print:hidden">
                                  {person.active ? (
                                    <button className={ghostButton} type="submit" form={removeForm}>
                                      Remove
                                    </button>
                                  ) : (
                                    <button className={ghostButton} type="submit" form={restoreForm}>
                                      Restore
                                    </button>
                                  )}
                                </td>
                              ) : null}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {item.people.length === 0 ? <p className="mt-3 text-sm text-ink/60">No one to show.</p> : null}
                  </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
        {showAll ? (
          <button className={`${primaryButton} mt-4 print:hidden`} type="submit">
            Save week
          </button>
        ) : null}
      </form>
      {canEdit
        ? sections.flatMap((item) =>
            item.people
              .filter((person) => person.entryId)
              .map((person) => (
                <div key={`entry-actions-${person.entryId}`}>
                  <form id={`edit-${person.entryId}`} action={updateDevelopmentEntryAction} />
                  <form
                    id={`delete-${person.entryId}`}
                    action={deleteDevelopmentEntryAction}
                    onSubmit={(event) => {
                      if (!window.confirm("Delete this activity? The person stays on the roster.")) event.preventDefault();
                    }}
                  >
                    <input type="hidden" name="id" value={person.entryId ?? ""} />
                    <input type="hidden" name="date" value={week} />
                    <input type="hidden" name="returnStore" value={store} />
                    <input type="hidden" name="returnPosition" value={position} />
                  </form>
                </div>
              )),
          )
        : null}
      {managePeople
        ? sections.flatMap((item) =>
            item.people.filter((person, index) => item.people.findIndex((row) => row.id === person.id) === index).map((person) => (
              <div key={person.id}>
                <form id={`person-${person.id}`} action={updateDevelopmentPersonAction} />
                <form
                  id={`remove-${person.id}`}
                  action={deactivateDevelopmentPersonAction}
                  onSubmit={(event) => {
                    if (!window.confirm(`Remove ${person.name} from the roster? Past weeks and training history stay.`)) {
                      event.preventDefault();
                    }
                  }}
                >
                  <input type="hidden" name="id" value={person.id} />
                  <input type="hidden" name="date" value={week} />
                  <input type="hidden" name="returnStore" value={store} />
                  <input type="hidden" name="returnPosition" value={position} />
                </form>
                <form id={`restore-${person.id}`} action={restoreDevelopmentPersonAction}>
                  <input type="hidden" name="id" value={person.id} />
                  <input type="hidden" name="date" value={week} />
                  <input type="hidden" name="returnStore" value={store} />
                  <input type="hidden" name="returnPosition" value={position} />
                </form>
              </div>
            )),
          )
        : null}
    </div>
  );
}
