"use client";

import { useState, type ReactNode } from "react";
import { MenuPanel } from "@/components/choice-menu";
import { ChoiceMenu } from "@/components/choice-menu";

type PersonChoice = { id: string; name: string; storeNumber: string };
type ModuleChoice = { section: string; sectionTitle: string; sortOrder: number; name: string; value?: string };

function moduleValue(item: ModuleChoice) {
  return item.value ?? String(item.sortOrder);
}
type WeekChoice = { value: string; label: string };

const DATE_CHOICES = [
  ["all", "All Dates"],
  ["today", "Today"],
  ["yesterday", "Yesterday"],
  ["tomorrow", "Tomorrow"],
  ["this-week", "This Week"],
  ["last-week", "Last Week"],
  ["next-week", "Next Week"],
  ["this-month", "This Month"],
  ["custom", "Custom"],
] as const;

export function ReportFilters({
  report,
  reports,
  trainingType,
  trainingTypes,
  stores,
  selectedStores,
  entireOrg,
  locked,
  restaurantLabel,
  people,
  selectedPeople,
  modules,
  selectedModules,
  moduleParam,
  path,
  position,
  positions,
  range,
  from,
  to,
  week,
  weeks,
  rows,
  statusOptions,
  selectedStatuses,
  showDates,
  showModules,
  showPath,
  showWeek,
  showRows,
}: {
  report: string;
  reports: { id: string; label: string }[];
  trainingType: string;
  trainingTypes: { value: string; label: string }[];
  stores: string[];
  selectedStores: string[];
  entireOrg: boolean;
  locked: boolean;
  restaurantLabel: string;
  people: PersonChoice[];
  selectedPeople: string[] | null;
  modules: ModuleChoice[];
  selectedModules: string[] | null;
  path: string;
  position: string;
  positions: string[];
  range: string;
  from: string;
  to: string;
  week: string;
  weeks: WeekChoice[];
  rows: string;
  statusOptions: string[];
  selectedStatuses: string[] | null;
  showDates: boolean;
  showModules: boolean;
  showPath: boolean;
  showWeek: boolean;
  showRows: boolean;
  moduleParam?: string;
}) {
  const [kind, setKind] = useState(report);
  const [typeValue, setTypeValue] = useState(trainingType);
  const moduleField = moduleParam ?? "module";
  const [org, setOrg] = useState(entireOrg);
  const [pickedStores, setPickedStores] = useState<string[]>(entireOrg ? stores : selectedStores);
  const [peopleAll, setPeopleAll] = useState(selectedPeople === null);
  const [pickedPeople, setPickedPeople] = useState<string[]>(selectedPeople ?? people.map((person) => person.id));
  const [modulesAll, setModulesAll] = useState(selectedModules === null);
  const [pickedModules, setPickedModules] = useState<string[]>(selectedModules ?? modules.map(moduleValue));
  const [pathValue, setPathValue] = useState(path || "all");
  const [positionValue, setPositionValue] = useState(position || "all");
  const [rangeValue, setRangeValue] = useState(range || "all");
  const [rowValue, setRowValue] = useState(rows || "work");
  const [statusAll, setStatusAll] = useState(selectedStatuses === null);
  const [pickedStatuses, setPickedStatuses] = useState<string[]>(selectedStatuses ?? statusOptions);
  const noRestaurants = !locked && !org && pickedStores.length === 0;

  function openReport(nextReport: string, nextType = typeValue) {
    setKind(nextReport);
    setTypeValue(nextType);
    const params = new URLSearchParams();
    params.set("type", nextType);
    params.set("report", nextReport);
    if (!locked && org) params.set("org", "1");
    else if (!locked && pickedStores.length === 0) params.set("org", "0");
    else if (!locked) pickedStores.forEach((number) => params.append("store", number));
    window.location.href = `/reports?${params.toString()}`;
  }

  return (
    <form action="/reports" className="rounded-3xl border border-line bg-card p-4">
      {noRestaurants ? <input type="hidden" name="org" value="0" /> : null}
      {!locked && org ? <input type="hidden" name="org" value="1" /> : null}
      {!locked && !org
        ? pickedStores.map((number) => <input key={number} type="hidden" name="store" value={number} />)
        : null}
      {!peopleAll ? <input type="hidden" name="personFilter" value="1" /> : null}
      {!peopleAll ? pickedPeople.map((id) => <input key={id} type="hidden" name="person" value={id} />) : null}
      {showModules && !modulesAll ? <input type="hidden" name="moduleFilter" value="1" /> : null}
      {showModules && !modulesAll
        ? pickedModules.map((value) => <input key={value} type="hidden" name={moduleField} value={value} />)
        : null}
      {!statusAll ? <input type="hidden" name="statusFilter" value="1" /> : null}
      {!statusAll ? pickedStatuses.map((status) => <input key={status} type="hidden" name="status" value={status} />) : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <ChoiceMenu
          label="Type"
          name="type"
          value={typeValue}
          options={trainingTypes}
          onChange={(next) => openReport(next === "development" ? "development" : kind === "development" ? "completion" : kind, next)}
        />
        <ChoiceMenu
          label="Report"
          name="report"
          value={kind}
          options={reports.map((item) => ({ value: item.id, label: item.label }))}
          onChange={(next) => openReport(next, next === "development" ? "development" : typeValue === "development" ? "crew" : typeValue)}
        />
        {showWeek ? (
          <label className="text-sm font-semibold">
            Date
            <input className="mt-1 block min-h-11 w-full rounded-2xl border border-line bg-white px-3" type="date" name="date" defaultValue={week} />
          </label>
        ) : null}
        {locked ? (
          <p className="self-end text-sm text-ink/70">Restaurant: {restaurantLabel}</p>
        ) : (
          <MultiDropdown
            label="Restaurants"
            summary={org ? restaurantLabel : pickedStores.length === 0 ? "No Restaurants" : pickedStores.join(", ")}
          >
            <div className="mb-2 flex gap-2">
              <SmallButton
                label="Select All"
                onClick={() => {
                  const allOn = org || (stores.length > 0 && pickedStores.length === stores.length);
                  setOrg(!allOn);
                  setPickedStores(allOn ? [] : stores);
                }}
              />
              <SmallButton
                label="Clear All"
                onClick={() => {
                  setOrg(false);
                  setPickedStores([]);
                }}
              />
            </div>
            <label className="flex min-h-10 items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                className="h-5 w-5 accent-brick"
                checked={org}
                onChange={(event) => {
                  setOrg(event.target.checked);
                  if (event.target.checked) setPickedStores(stores);
                }}
              />
              {restaurantLabel}
            </label>
            {stores.map((number) => (
              <label key={number} className="flex min-h-10 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-brick"
                  checked={org || pickedStores.includes(number)}
                  disabled={org}
                  onChange={(event) => {
                    const next = event.target.checked ? [...pickedStores, number] : pickedStores.filter((item) => item !== number);
                    setPickedStores(next);
                    setOrg(next.length === stores.length);
                  }}
                />
                {number}
              </label>
            ))}
          </MultiDropdown>
        )}
        <MultiDropdown
          label="People"
          summary={namedSelection(peopleAll, "All People", "No People", pickedPeople.map((id) => people.find((person) => person.id === id)?.name))}
        >
          <div className="mb-2 flex gap-2">
            <SmallButton
              label="Select All"
              onClick={() => {
                const allOn = peopleAll || (people.length > 0 && pickedPeople.length === people.length);
                setPeopleAll(!allOn);
                setPickedPeople(allOn ? [] : people.map((person) => person.id));
              }}
            />
            <SmallButton
              label="Clear All"
              onClick={() => {
                setPeopleAll(false);
                setPickedPeople([]);
              }}
            />
          </div>
          {groupPeople(people).map((group) => (
            <div key={group.store} className="mt-2">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink/50">{group.store}</p>
              {group.people.map((person) => (
                <label key={person.id} className="flex min-h-10 items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-brick"
                    checked={peopleAll || pickedPeople.includes(person.id)}
                    disabled={peopleAll}
                    onChange={(event) => {
                      const next = event.target.checked ? [...pickedPeople, person.id] : pickedPeople.filter((id) => id !== person.id);
                      setPickedPeople(next);
                      setPeopleAll(next.length === people.length);
                    }}
                  />
                  {person.name}
                </label>
              ))}
            </div>
          ))}
        </MultiDropdown>
        {showPath ? (
          <ChoiceMenu
            label="Path"
            name="path"
            value={pathValue}
            onChange={setPathValue}
            options={[
              { value: "all", label: "All Paths" },
              { value: "SERVICE", label: "Service" },
              { value: "PRODUCTION", label: "Production" },
              { value: "none", label: "Needs a Path" },
            ]}
          />
        ) : null}
        <ChoiceMenu
          label="Position"
          name="position"
          value={positionValue}
          onChange={setPositionValue}
          options={[{ value: "all", label: "All Positions" }, ...positions.map((item) => ({ value: item, label: item }))]}
        />
        <MultiDropdown
          label="Status"
          summary={namedSelection(statusAll, "All Statuses", "No Statuses", pickedStatuses)}
        >
          <div className="mb-2 flex gap-2">
            <SmallButton
              label="Select All"
              onClick={() => {
                const allOn = statusAll || (statusOptions.length > 0 && pickedStatuses.length === statusOptions.length);
                setStatusAll(!allOn);
                setPickedStatuses(allOn ? [] : statusOptions);
              }}
            />
            <SmallButton
              label="Clear All"
              onClick={() => {
                setStatusAll(false);
                setPickedStatuses([]);
              }}
            />
          </div>
          {statusOptions.map((status) => (
            <label key={status} className="flex min-h-10 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="h-5 w-5 accent-brick"
                checked={statusAll || pickedStatuses.includes(status)}
                disabled={statusAll}
                onChange={(event) => {
                  const next = event.target.checked ? [...pickedStatuses, status] : pickedStatuses.filter((item) => item !== status);
                  setPickedStatuses(next);
                  setStatusAll(next.length === statusOptions.length);
                }}
              />
              {status}
            </label>
          ))}
        </MultiDropdown>
        {showModules ? (
          <MultiDropdown
            label="Module"
            summary={namedSelection(modulesAll, "All Modules", "No Modules", pickedModules.map((value) => modules.find((item) => moduleValue(item) === value)?.name))}
          >
            <div className="mb-2 flex gap-2">
              <SmallButton
                label="Select All"
                onClick={() => {
                  const allOn = modulesAll || (modules.length > 0 && pickedModules.length === modules.length);
                  setModulesAll(!allOn);
                  setPickedModules(allOn ? [] : modules.map(moduleValue));
                }}
              />
              <SmallButton
                label="Clear All"
                onClick={() => {
                  setModulesAll(false);
                  setPickedModules([]);
                }}
              />
            </div>
            {modules.length === 0 ? <p className="text-sm font-normal text-ink/60">No modules yet.</p> : null}
            {[...new Set(["ORIENTATION", "FOUNDATION", "SERVICE", "PRODUCTION", ...modules.map((item) => item.section)])].map((section) => {
              const items = modules.filter((item) => item.section === section);
              if (items.length === 0) return null;
              return (
                <div key={section} className="mt-2">
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-ink/50">{items[0]?.sectionTitle ?? section}</p>
                  {items.map((item) => {
                    const value = moduleValue(item);
                    return (
                      <label key={value} className="flex min-h-10 items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-brick"
                          checked={modulesAll || pickedModules.includes(value)}
                          disabled={modulesAll}
                          onChange={(event) => {
                            const next = event.target.checked ? [...pickedModules, value] : pickedModules.filter((order) => order !== value);
                            setPickedModules(next);
                            setModulesAll(next.length === modules.length);
                          }}
                        />
                        {item.name}
                      </label>
                    );
                  })}
                </div>
              );
            })}
          </MultiDropdown>
        ) : null}
        {showDates ? (
          <ChoiceMenu
            label="Dates"
            name="range"
            value={rangeValue}
            onChange={setRangeValue}
            options={DATE_CHOICES.map(([value, label]) => ({ value, label }))}
          />
        ) : null}
        {showRows ? (
          <ChoiceMenu
            label="Rows"
            name="rows"
            value={rowValue}
            onChange={setRowValue}
            options={[
              { value: "work", label: "With Work" },
              { value: "all", label: "Everyone" },
            ]}
          />
        ) : null}
      </div>
      {showDates && rangeValue === "custom" ? (
        <div className="mt-3 flex flex-wrap gap-3">
          <label className="text-sm font-semibold">
            From
            <input className="mt-1 block min-h-11 rounded-2xl border border-line bg-white px-3" type="date" name="from" defaultValue={from} required />
          </label>
          <label className="text-sm font-semibold">
            To
            <input className="mt-1 block min-h-11 rounded-2xl border border-line bg-white px-3" type="date" name="to" defaultValue={to} required />
          </label>
        </div>
      ) : null}
      <button className="mt-4 min-h-11 rounded-full bg-bark px-4 text-sm font-semibold text-white" type="submit">
        Apply
      </button>
    </form>
  );
}

function namedSelection(all: boolean, allLabel: string, noneLabel: string, names: Array<string | undefined>) {
  if (all) return allLabel;
  const chosen = names.filter((name): name is string => Boolean(name));
  if (chosen.length === 0) return names.length === 0 ? noneLabel : "Selected";
  return chosen.join(", ");
}

function groupPeople(people: PersonChoice[]) {
  const groups = new Map<string, PersonChoice[]>();
  for (const person of people) {
    const list = groups.get(person.storeNumber) ?? [];
    list.push(person);
    groups.set(person.storeNumber, list);
  }
  return [...groups.entries()].map(([store, list]) => ({ store, people: list }));
}

function MultiDropdown({ label, summary, children }: { label: string; summary: string; children: ReactNode }) {
  return (
    <MenuPanel label={label} summary={summary}>
      {children}
    </MenuPanel>
  );
}

function SmallButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button className="min-h-10 rounded-full border border-line px-3 text-sm font-semibold" type="button" onClick={onClick}>
      {label}
    </button>
  );
}
