"use client";

import { useMemo, useState, useTransition } from "react";
import { bulkSignOffAction, getSignOffRosterAction } from "@/app/actions";
import { CollapsibleSections } from "@/components/collapsible-sections";
import { fieldClass, ghostButton, primaryButton } from "@/components/ui";
import { SECTIONS, SECTION_TITLES, groupByTrainerPosition, type SectionId } from "@/lib/constants";
import { formatLongDate, todayIso } from "@/lib/format";
import type { SignOffPerson } from "@/lib/types";

type CatalogModule = {
  id: string;
  language: string;
  section: string;
  name: string;
  sortOrder: number;
};

type Trainer = { id: string; name: string; position: string; isGm: boolean };

export function BulkSignOff({
  stores,
  modules,
}: {
  stores: { id: string; number: string; name: string }[];
  modules: CatalogModule[];
}) {
  const today = todayIso();
  const [storeId, setStoreId] = useState(stores.length === 1 ? stores[0].id : "");
  const [people, setPeople] = useState<SignOffPerson[]>([]);
  const [trainers, setTrainers] = useState<Trainer[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [mode, setMode] = useState<"path" | "modules">("path");
  const [path, setPath] = useState<"SERVICE" | "PRODUCTION">("SERVICE");
  const [language, setLanguage] = useState<"en" | "es">("en");
  const [moduleIds, setModuleIds] = useState<string[]>([]);
  const [completedDate, setCompletedDate] = useState(today);
  const [trainerId, setTrainerId] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const visiblePeople = people.filter((person) => person.name.toLowerCase().includes(query.trim().toLowerCase()));
  const chosenPeople = people.filter((person) => selected.includes(person.key));
  const languageModules = modules.filter((module) => module.language === language);
  const pathSections = path === "SERVICE" ? ["ORIENTATION", "FOUNDATION", "SERVICE"] : ["ORIENTATION", "FOUNDATION", "PRODUCTION"];
  const pathModuleCount = languageModules.filter((module) => pathSections.includes(module.section)).length;
  const moduleCount = mode === "path" ? pathModuleCount : moduleIds.length;
  const groups = groupByTrainerPosition(trainers);

  const sections = useMemo(
    () =>
      SECTIONS.map((section) => ({
        section,
        modules: languageModules.filter((module) => module.section === section),
      })).filter((group) => group.modules.length > 0),
    [languageModules],
  );

  function loadStore(nextStoreId: string) {
    setStoreId(nextStoreId);
    setPeople([]);
    setTrainers([]);
    setSelected([]);
    setTrainerId("");
    setQuery("");
    setConfirming(false);
    setNotice("");
    setError("");
    if (!nextStoreId) return;
    startTransition(async () => {
      const result = await getSignOffRosterAction(nextStoreId);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setPeople(result.roster.people);
      setTrainers(result.roster.trainers);
    });
  }

  function togglePerson(key: string) {
    setSelected((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
    setConfirming(false);
  }

  function toggleModule(id: string) {
    setModuleIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
    setConfirming(false);
  }

  function apply() {
    setError("");
    setNotice("");
    startTransition(async () => {
      const result = await bulkSignOffAction({
        storeId,
        people: chosenPeople.map((person) => ({ traineeId: person.traineeId, employeeId: person.employeeId })),
        mode,
        path,
        moduleIds: mode === "modules" ? moduleIds : [],
        language,
        completedDate,
        trainerId,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setConfirming(false);
      setSelected([]);
      setNotice(
        `Signed off ${result.result.signed} module${result.result.signed === 1 ? "" : "s"}. Skipped ${result.result.skipped} already signed off.${result.result.created ? ` Added ${result.result.created} trainee${result.result.created === 1 ? "" : "s"}.` : ""}`,
      );
      const refreshed = await getSignOffRosterAction(storeId);
      if (refreshed.ok) setPeople(refreshed.roster.people);
    });
  }

  return (
    <div className="space-y-4">
      {error ? <p className="rounded-2xl bg-brick/10 px-4 py-3 text-sm font-semibold text-brick-dark">{error}</p> : null}
      {notice ? <p className="rounded-2xl bg-moss/15 px-4 py-3 text-sm font-semibold text-moss">{notice}</p> : null}

      <label className="block max-w-xs text-sm font-semibold">
        Store
        <select
          className={`${fieldClass} mt-1`}
          value={storeId}
          onChange={(event) => loadStore(event.target.value)}
        >
          <option value="">Choose a store</option>
          {stores.map((store) => (
            <option key={store.id} value={store.id}>
              {store.number}
            </option>
          ))}
        </select>
      </label>

      {storeId ? (
        <section className="rounded-3xl border border-line bg-card p-4">
          <h2 className="font-display text-2xl">People</h2>
          <label className="mt-3 block max-w-xs text-sm font-semibold">
            Name
            <input
              className={`${fieldClass} mt-1`}
              value={query}
              placeholder="Search name"
              aria-label="Search name"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className={ghostButton} type="button" onClick={() => setSelected(visiblePeople.map((person) => person.key))}>
              Select All
            </button>
            <button className={ghostButton} type="button" onClick={() => setSelected([])}>
              Clear
            </button>
          </div>
          <ul className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line">
            {visiblePeople.length === 0 ? (
              <li className="px-4 py-3 text-sm text-ink/60">{pending ? "Loading people." : "No one at this restaurant matches that name."}</li>
            ) : (
              visiblePeople.map((person) => (
                <li key={person.key}>
                  <label className="flex cursor-pointer items-center gap-3 px-4 py-3">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-brick"
                      checked={selected.includes(person.key)}
                      onChange={() => togglePerson(person.key)}
                    />
                    <span>
                      <span className="font-semibold">{person.name}</span>
                      <span className="ml-2 text-sm text-ink/60">
                        {person.position || "No position"}
                        {person.trainee ? "" : " · Not a trainee yet"}
                        {person.path ? ` · ${person.path === "SERVICE" ? "Service" : "Production"}` : ""}
                      </span>
                    </span>
                  </label>
                </li>
              ))
            )}
          </ul>
        </section>
      ) : (
        <p className="text-sm text-ink/60">Choose a store to see that restaurant's people.</p>
      )}

      <section className="rounded-3xl border border-line bg-card p-4">
        <h2 className="font-display text-2xl">What To Sign Off</h2>
        <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold">
          <label className="flex items-center gap-2">
            <input type="radio" name="mode" checked={mode === "path"} onChange={() => { setMode("path"); setConfirming(false); }} />
            Complete Path
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="mode" checked={mode === "modules"} onChange={() => { setMode("modules"); setConfirming(false); }} />
            Chosen Modules
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-3">
          <label className="text-sm font-semibold">
            Path
            <select className={`${fieldClass} mt-1`} value={path} onChange={(event) => { setPath(event.target.value === "PRODUCTION" ? "PRODUCTION" : "SERVICE"); setConfirming(false); }}>
              <option value="SERVICE">Service</option>
              <option value="PRODUCTION">Production</option>
            </select>
          </label>
          <label className="text-sm font-semibold">
            Language For New Trainees
            <select className={`${fieldClass} mt-1`} value={language} onChange={(event) => { setLanguage(event.target.value === "es" ? "es" : "en"); setModuleIds([]); setConfirming(false); }}>
              <option value="en">English</option>
              <option value="es">Spanish</option>
            </select>
          </label>
          <label className="text-sm font-semibold">
            Sign-Off Date
            <input className={`${fieldClass} mt-1`} type="date" value={completedDate} onChange={(event) => { setCompletedDate(event.target.value); setConfirming(false); }} />
          </label>
          <label className="text-sm font-semibold">
            Qualified Trainer
            <select className={`${fieldClass} mt-1`} value={trainerId} onChange={(event) => { setTrainerId(event.target.value); setConfirming(false); }}>
              <option value="">Choose a trainer</option>
              {groups.map((group) => (
                <optgroup key={group.position} label={group.position}>
                  {group.people.map((trainer) => (
                    <option key={trainer.id} value={trainer.id}>
                      {trainer.name}
                      {trainer.isGm ? " · GM" : ""}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        </div>
        {mode === "modules" ? (
          <div className="mt-4">
            <CollapsibleSections
              startOpen={sections.map((group) => group.section)}
              sections={sections.map((group) => ({
                id: group.section,
                title: SECTION_TITLES[language][group.section as SectionId],
                count: `${group.modules.filter((module) => moduleIds.includes(module.id)).length}/${group.modules.length}`,
                body: (
                  <div>
                    <button
                      className={ghostButton}
                      type="button"
                      onClick={() => {
                        const ids = group.modules.map((module) => module.id);
                        const allOn = ids.every((id) => moduleIds.includes(id));
                        setModuleIds((current) => (allOn ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])]));
                        setConfirming(false);
                      }}
                    >
                      {group.modules.every((module) => moduleIds.includes(module.id)) ? "Clear Section" : "Select Section"}
                    </button>
                    <ul className="mt-3 divide-y divide-line">
                      {group.modules.map((module) => (
                        <li key={module.id}>
                          <label className="flex cursor-pointer items-center gap-3 py-2">
                            <input
                              type="checkbox"
                              className="h-5 w-5 accent-brick"
                              checked={moduleIds.includes(module.id)}
                              onChange={() => toggleModule(module.id)}
                            />
                            <span>
                              {String(module.sortOrder).padStart(2, "0")} · {module.name}
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                ),
              }))}
            />
          </div>
        ) : (
          <p className="mt-3 text-sm text-ink/70">
            {path === "SERVICE" ? "Service" : "Production"} includes Foundation and that section. {pathModuleCount} modules.
          </p>
        )}
      </section>

      {confirming ? (
        <section className="rounded-3xl border border-brick bg-card p-4">
          <h2 className="font-display text-2xl">Confirm Sign-Off</h2>
          <p className="mt-2 text-sm">
            Sign off {chosenPeople.length} {chosenPeople.length === 1 ? "person" : "people"} on {moduleCount}{" "}
            {moduleCount === 1 ? "module" : "modules"}.
          </p>
          <p className="mt-1 text-sm text-ink/70">
            {completedDate ? formatLongDate(completedDate) : "Choose a date"} · {trainers.find((trainer) => trainer.id === trainerId)?.name || "Choose a trainer"}
            . Modules that are already signed off are skipped.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className={primaryButton} type="button" disabled={pending} onClick={apply}>
              {pending ? "Signing Off" : "Sign Off"}
            </button>
            <button className={ghostButton} type="button" onClick={() => setConfirming(false)}>
              Back
            </button>
          </div>
        </section>
      ) : (
        <button
          className={primaryButton}
          type="button"
          disabled={!storeId || chosenPeople.length === 0 || moduleCount === 0 || !completedDate || !trainerId || pending}
          onClick={() => {
            setError("");
            setConfirming(true);
          }}
        >
          Review Sign-Off
        </button>
      )}
    </div>
  );
}
