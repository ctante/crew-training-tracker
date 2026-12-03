"use client";

import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Disclosure } from "@/components/disclosure";

type Menus = { openId: string | null; setOpenId: (id: string | null) => void };
const MenusContext = createContext<Menus | null>(null);

function MenuScope({ children }: { children: ReactNode }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const value = useMemo(() => ({ openId, setOpenId }), [openId]);
  return <MenusContext.Provider value={value}>{children}</MenusContext.Provider>;
}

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
    <MenuScope>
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
        <label className="text-sm font-semibold">
          Type
          <select
            className="mt-1 block min-h-11 w-full rounded-2xl border border-line bg-white px-3"
            name="type"
            value={typeValue}
            onChange={(event) => {
              const next = event.target.value;
              openReport(next === "development" ? "development" : kind === "development" ? "completion" : kind, next);
            }}
          >
            {trainingTypes.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Report
          <select
            className="mt-1 block min-h-11 w-full rounded-2xl border border-line bg-white px-3"
            name="report"
            value={kind}
            onChange={(event) => {
              const next = event.target.value;
              openReport(next, next === "development" ? "development" : typeValue === "development" ? "crew" : typeValue);
            }}
          >
            {reports.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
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
          <label className="text-sm font-semibold">
            Path
            <select className="mt-1 block min-h-11 w-full rounded-2xl border border-line bg-white px-3" name="path" value={pathValue} onChange={(event) => setPathValue(event.target.value)}>
              <option value="all">All Paths</option>
              <option value="SERVICE">Service</option>
              <option value="PRODUCTION">Production</option>
              <option value="none">Needs a Path</option>
            </select>
          </label>
        ) : null}
        <label className="text-sm font-semibold">
          Position
          <select className="mt-1 block min-h-11 w-full rounded-2xl border border-line bg-white px-3" name="position" value={positionValue} onChange={(event) => setPositionValue(event.target.value)}>
            <option value="all">All Positions</option>
            {positions.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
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
          <label className="text-sm font-semibold">
            Dates
            <select className="mt-1 block min-h-11 w-full rounded-2xl border border-line bg-white px-3" name="range" value={rangeValue} onChange={(event) => setRangeValue(event.target.value)}>
              {DATE_CHOICES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {showRows ? (
          <label className="text-sm font-semibold">
            Rows
            <select className="mt-1 block min-h-11 w-full rounded-2xl border border-line bg-white px-3" name="rows" value={rowValue} onChange={(event) => setRowValue(event.target.value)}>
              <option value="work">With Work</option>
              <option value="all">Everyone</option>
            </select>
          </label>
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
    </MenuScope>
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
  const id = useId();
  const menus = useContext(MenusContext);
  const rootRef = useRef<HTMLDivElement>(null);
  const open = menus?.openId === id;
  const setOpen = (next: boolean) => menus?.setOpenId(next ? id : menus.openId === id ? null : menus.openId);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || !rootRef.current?.contains(target)) menus?.setOpenId(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") menus?.setOpenId(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, menus]);

  return (
    <div ref={rootRef} className="relative text-sm font-semibold" data-dropdown={label}>
      <span id={`${id}-label`}>{label}</span>
      <button
        type="button"
        className="mt-1 flex min-h-11 w-full items-center justify-between rounded-2xl border border-line bg-white px-3 text-left font-normal"
        aria-expanded={open}
        aria-labelledby={`${id}-label`}
        onClick={() => setOpen(!open)}
      >
        <Disclosure open={open} className="min-w-0 flex-1">
          <span className="truncate">{summary}</span>
        </Disclosure>
      </button>
      {open ? (
        <div
          className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-2xl border border-line bg-card p-3 shadow-lg"
          data-dropdown-panel={label}
          onClick={(event) => {
            const target = event.target;
            if (!(target instanceof Element) || !target.closest("input, label, button")) return;
            event.stopPropagation();
            queueMicrotask(() => setOpen(false));
          }}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

function SmallButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button className="min-h-10 rounded-full border border-line px-3 text-sm font-semibold" type="button" onClick={onClick}>
      {label}
    </button>
  );
}
