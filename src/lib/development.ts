import { redirect } from "next/navigation";
import sheet from "./development-sheet.json";
import { access, allows, assertPermission, isFullAdmin, seesStoreId, visibleStoreNumbers, type Access } from "./access";
import { TRAINER_POSITION_ORDER, canonicalTrainerPosition, compareTrainers, developmentPosition, rosterTrainerPosition } from "./constants";
import { parseCsv, toCsv } from "./csv";
import { renderReportPdf, reportPdfSections } from "./pdf-report";
import { listDate } from "./reports";
import { prisma } from "./db";
import {
  convertHours,
  developmentHours,
  dueWeekLabel,
  mondayOf,
  parseWeekLabel,
  preferredWeek,
  weekChoices,
  type DevelopmentStoreWeek,
} from "./development-hours";
import { linkEmployees, linkedPosition, visibleLinkedWhere } from "./employees";
import { addDays, normalizeStoreNumber, todayIso } from "./format";

export {
  HOUR_CHOICES,
  convertHours,
  developmentDurationLabel,
  developmentHours,
  developmentDayHeading,
  boardWeekLabel,
  dueWeekLabel,
  formatHourTotal,
  mondayOf,
  nextWeek,
  parseWeekLabel,
  preferredWeek,
  weekChoices,
  weekLabel,
  type DevelopmentPerson,
  type DevelopmentStoreWeek,
} from "./development-hours";

export type SheetPerson = { name: string; position: string; hours: string; comments: string };
export type SheetStore = { store: string; week: string; notes: string; people: SheetPerson[] };

export function personKey(name: string): string {
  return name.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ");
}

export function sortTaskLabels(labels: string[]): string[] {
  return [...labels].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
}

function bundledSheet(): SheetStore[] {
  return sheet.stores;
}

export async function importDevelopmentRows(
  rows: { storeNumber: string; name: string; hours: string; comments: string; trainingNeeded?: string; weekStart: string; date?: string; notes?: string }[],
) {
  const who = await access();
  assertPermission(who, "edit_development");
  const taskLabels = new Set((await prisma.developmentTask.findMany()).map((task) => task.label));
  const stores = await prisma.store.findMany({ include: { staff: { where: { active: true } } } });
  const byNumber = new Map(stores.map((store) => [store.number, store]));
  const unmatched: { storeNumber: string; name: string }[] = [];
  const missingStores = new Set<string>();
  let entries = 0;
  const notesByStore = new Map<string, { storeId: string; weekStart: string; notes: string }>();

  for (const row of rows) {
    const store = byNumber.get(row.storeNumber);
    if (!store) {
      missingStores.add(row.storeNumber);
      if (row.name) unmatched.push({ storeNumber: row.storeNumber, name: row.name });
      continue;
    }
    if (row.notes) {
      notesByStore.set(`${store.id}:${row.weekStart}`, { storeId: store.id, weekStart: row.weekStart, notes: row.notes });
    }
    if (!row.name || (!row.hours && !row.comments)) continue;
    const key = personKey(row.name);
    const matches = store.staff.filter((person) => personKey(person.name) === key);
    if (matches.length === 0) {
      unmatched.push({ storeNumber: store.number, name: row.name });
      continue;
    }
    const activityDate = row.date && /^\d{4}-\d{2}-\d{2}$/.test(row.date) ? row.date : row.weekStart;
    const bucket = mondayOf(activityDate);
    const week = await prisma.developmentWeek.upsert({
      where: { storeId_weekStart: { storeId: store.id, weekStart: bucket } },
      create: { storeId: store.id, weekStart: bucket, date: bucket },
      update: { date: bucket },
    });
    const hours = convertHours(row.hours).hours;
    const trainingNeeded = taskLabels.has(row.trainingNeeded ?? "")
      ? (row.trainingNeeded ?? "")
      : taskLabels.has(row.comments.trim())
        ? row.comments.trim()
        : "";
    for (const person of matches) {
      const existing = await prisma.developmentEntry.findFirst({
        where: { weekId: week.id, staffId: person.id, hours, trainingNeeded, comments: row.comments, date: activityDate },
      });
      if (!existing) {
        await prisma.developmentEntry.create({
          data: { weekId: week.id, staffId: person.id, hours, trainingNeeded, comments: row.comments, date: activityDate },
        });
      }
    }
    entries += 1;
  }

  let notes = 0;
  for (const note of notesByStore.values()) {
    await prisma.developmentWeek.upsert({
      where: { storeId_weekStart: { storeId: note.storeId, weekStart: note.weekStart } },
      create: { storeId: note.storeId, weekStart: note.weekStart, date: mondayOf(note.weekStart), notes: note.notes },
      update: { notes: note.notes, date: mondayOf(note.weekStart) },
    });
    notes += 1;
  }
  return { entries, notes, unmatched, missingStores: [...missingStores] };
}

export function bundledDevelopmentRows(year = 2026) {
  const rows: { storeNumber: string; name: string; hours: string; comments: string; weekStart: string; notes?: string }[] = [];
  for (const store of bundledSheet()) {
    const weekStart = parseWeekLabel(store.week, year);
    if (!weekStart) continue;
    const storeNumber = normalizeStoreNumber(store.store);
    if (store.notes) {
      rows.push({ storeNumber, name: "", hours: "", comments: "", weekStart, notes: store.notes });
    }
    for (const person of store.people) {
      if (!person.hours && !person.comments) continue;
      rows.push({
        storeNumber,
        name: person.name,
        hours: person.hours,
        comments: person.comments,
        weekStart,
      });
    }
  }
  return rows;
}

export async function importBundledDevelopmentSheet() {
  const result = await importDevelopmentRows(bundledDevelopmentRows());
  const unmatched = result.unmatched.map((row) => `${row.storeNumber} ${row.name}`).join("; ");
  console.log(
    `Development sheet: ${result.entries} entries, ${result.notes} store notes, ${result.unmatched.length} unmatched.${unmatched ? ` Unmatched: ${unmatched}` : ""}`,
  );
  if (result.missingStores.length) console.log(`Development sheet missing restaurants: ${result.missingStores.join(", ")}.`);
  const normalized = await normalizeDevelopmentEntries();
  return { ...result, ...normalized };
}

export async function normalizeDevelopmentEntries() {
  const tasks = new Set((await prisma.developmentTask.findMany()).map((task) => task.label));
  const entries = await prisma.developmentEntry.findMany({ include: { staff: true, week: { include: { store: true } } } });
  const unconverted: string[] = [];
  let hoursChanged = 0;
  let trainingSet = 0;
  for (const entry of entries) {
    const hours = convertHours(entry.hours);
    const comment = entry.comments.trim();
    const trainingNeeded = entry.trainingNeeded || (tasks.has(comment) ? comment : "");
    if (!hours.converted) unconverted.push(`${entry.week.store.number} ${entry.staff?.name || "—"}: ${entry.hours}`);
    const nextHours = hours.converted ? hours.hours : entry.hours;
    if (nextHours !== entry.hours || trainingNeeded !== entry.trainingNeeded) {
      await prisma.developmentEntry.update({
        where: { id: entry.id },
        data: { hours: nextHours, trainingNeeded },
      });
      if (nextHours !== entry.hours) hoursChanged += 1;
      if (trainingNeeded && trainingNeeded !== entry.trainingNeeded) trainingSet += 1;
    }
  }
  console.log(
    `Development hours converted: ${hoursChanged}. Unconverted: ${unconverted.length ? unconverted.join("; ") : "none"}.`,
  );
  console.log(`Development training needed set from comments: ${trainingSet}.`);
  return { hoursChanged, unconverted, trainingSet };
}

export function parseDevelopmentCsv(csv: string, date: string) {
  const table = parseCsv(csv);
  if (table.length < 2) throw new Error("Add a header row and at least one person.");
  const headers = table[0].map((header) => header.trim().toLowerCase());
  const index = (names: string[]) => names.map((name) => headers.indexOf(name)).find((item) => item >= 0) ?? -1;
  const nameCol = index(["employee", "name"]);
  const storeCol = index(["restaurant", "store", "store number"]);
  const hoursCol = index(["training hours needed", "hours"]);
  const commentsCol = index(["comments", "work", "work/comments"]);
  const trainingCol = index(["development activity", "actividad de desarrollo", "training needed"]);
  const dateCol = index(["date"]);
  if (nameCol < 0 || storeCol < 0) throw new Error("The header needs Employee and Restaurant columns.");
  return table.slice(1).flatMap((row) => {
    const name = (row[nameCol] ?? "").trim();
    const storeNumber = normalizeStoreNumber(row[storeCol] ?? "");
    if (!name || name === "(Store note)") return [];
    const cell = dateCol >= 0 ? (row[dateCol] ?? "").trim() : "";
    const activityDate = /^\d{4}-\d{2}-\d{2}$/.test(cell) ? cell : date;
    return [
      {
        storeNumber,
        name,
        hours: hoursCol >= 0 ? (row[hoursCol] ?? "").trim() : "",
        comments: commentsCol >= 0 ? (row[commentsCol] ?? "").trim() : "",
        trainingNeeded: trainingCol >= 0 ? (row[trainingCol] ?? "").trim() : "",
        weekStart: mondayOf(activityDate),
        date: activityDate,
      },
    ];
  });
}

async function scopedStores(who: Access, requested?: string) {
  const visible = visibleStoreNumbers(who);
  const stores = await prisma.store.findMany({
    where: visible ? { number: { in: visible } } : undefined,
    orderBy: { number: "asc" },
  });
  if (!requested || requested === "all") return stores;
  const store = stores.find((item) => item.number === requested);
  if (!store || !seesStoreId(who, store.id)) redirect("/development");
  return [store];
}

function isIsoDate(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

export function developmentDateAllowed(date: string) {
  if (!isIsoDate(date)) return false;
  const monday = mondayOf(todayIso());
  const start = addDays(monday, -7);
  const end = addDays(monday, 4 * 7 + 6);
  return date >= start && date <= end;
}

export async function getDevelopment(filters: {
  week?: string;
  date?: string;
  store?: string;
  storeNumbers?: string[];
  none?: boolean;
  position?: string;
  showInactive?: boolean;
  query?: string;
  staffIds?: string[] | null;
  span?: "day" | "week";
  allDates?: boolean;
  from?: string;
  to?: string;
}) {
  const who = await access();
  if (!allows(who, "view_development")) redirect("/");
  const choices = await scopedStores(who);
  const today = todayIso();
  const requested = isIsoDate(filters.date) ? filters.date : isIsoDate(filters.week) ? filters.week : "";
  const viewingWeek = filters.span !== "day";
  let anchor = requested || today;
  if (!requested && viewingWeek) {
    const worked = await prisma.developmentEntry.findMany({
      where: {
        week: { storeId: { in: choices.map((store) => store.id) } },
        OR: [{ hours: { not: "" } }, { trainingNeeded: { not: "" } }, { comments: { not: "" } }],
      },
      select: { date: true },
    });
    const weeks = [...new Set(worked.map((row) => mondayOf(row.date)).filter(Boolean))].sort();
    anchor = preferredWeek(mondayOf(today), weeks);
  }
  const weekStart = mondayOf(anchor);
  const weekEnd = addDays(weekStart, 6);
  const bounded = Boolean(filters.from && filters.to);
  const allDates = Boolean(filters.allDates);
  const rangeStart = bounded ? filters.from! : viewingWeek ? weekStart : anchor;
  const rangeEnd = bounded ? filters.to! : viewingWeek ? weekEnd : anchor;
  const date = rangeStart;
  const requestedNumbers = filters.storeNumbers?.filter(Boolean) ?? [];
  const stores = filters.none
    ? []
    : requestedNumbers.length
      ? choices.filter((store) => requestedNumbers.includes(store.number))
      : await scopedStores(who, filters.store);
  const position = filters.position && filters.position !== "all" ? filters.position : "";
  const personText = (filters.query ?? "").trim();
  const needle = personText.toLowerCase();
  const staffIds = filters.staffIds ? new Set(filters.staffIds) : null;
  const staff = await prisma.staff.findMany({
    where: {
      storeId: { in: stores.map((store) => store.id) },
      ...visibleLinkedWhere(Boolean(filters.showInactive)),
    },
    include: { employee: { select: { position: true } } },
  });
  const weeks = await prisma.developmentWeek.findMany({
    where: {
      storeId: { in: stores.map((store) => store.id) },
      ...(allDates
        ? {}
        : bounded
          ? { weekStart: { gte: mondayOf(rangeStart), lte: mondayOf(rangeEnd) } }
          : { weekStart: mondayOf(date) }),
    },
    include: { entries: { where: allDates ? {} : { date: { gte: rangeStart, lte: rangeEnd } } } },
  });
  const weeksByStore = new Map<string, typeof weeks>();
  for (const week of weeks) {
    const list = weeksByStore.get(week.storeId) ?? [];
    list.push(week);
    weeksByStore.set(week.storeId, list);
  }
  const sections: DevelopmentStoreWeek[] = stores.map((store) => {
    const storeWeeks = weeksByStore.get(store.id) ?? [];
    const entries = storeWeeks.flatMap((week) => week.entries);
    const noteEntries = storeWeeks
      .map((week) => ({ date: week.date || week.weekStart, notes: week.notes.trim() }))
      .filter((note) => note.notes);
    const notes = noteEntries.map((note) => note.notes).join("\n");
    const atStore = staff
      .filter((person) => person.storeId === store.id)
      .filter((person) => {
        if (!position) return true;
        const shown = linkedPosition(person);
        return shown === position || canonicalTrainerPosition(shown) === position;
      })
      .filter((person) => !needle || person.name.toLowerCase().includes(needle))
      .filter((person) => !staffIds || staffIds.has(person.id));
    const known = new Set(atStore.map((person) => person.id));
    const withWork = new Set<string>();
    const people = [
      ...entries.flatMap((entry) => {
        if (!entry.staffId) {
          if (position || needle || staffIds) return [];
          return [
            {
              id: "",
              entryId: entry.id,
              rowKey: entry.id,
              name: "",
              position: "",
              active: true,
              hours: entry.hours,
              trainingNeeded: entry.trainingNeeded,
              comments: entry.comments,
              date: entry.date,
            },
          ];
        }
        if (!known.has(entry.staffId)) return [];
        const person = atStore.find((item) => item.id === entry.staffId);
        if (!person) return [];
        withWork.add(person.id);
        return [
          {
            id: person.id,
            entryId: entry.id,
            rowKey: entry.id,
            name: person.name,
            position: linkedPosition(person),
            active: person.active,
            hours: entry.hours,
            trainingNeeded: entry.trainingNeeded,
            comments: entry.comments,
            date: entry.date,
          },
        ];
      }),
      ...atStore
        .filter((person) => !withWork.has(person.id))
        .map((person) => ({
          id: person.id,
          entryId: null,
          rowKey: `staff:${person.id}`,
          name: person.name,
          position: linkedPosition(person),
          active: person.active,
          hours: "",
          trainingNeeded: "",
          comments: "",
          date: viewingWeek && today >= weekStart && today <= weekEnd ? today : date,
        })),
    ].sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        Number(b.active) - Number(a.active) ||
        compareTrainers(a, b) ||
        a.trainingNeeded.localeCompare(b.trainingNeeded) ||
        a.comments.localeCompare(b.comments),
    );
    return {
      id: store.id,
      number: store.number,
      notes,
      noteEntries,
      hoursTotal: people.reduce((sum, person) => sum + developmentHours(person.hours), 0),
      people,
    };
  });
  return {
    date,
    weekStart,
    weekEnd,
    label: viewingWeek ? dueWeekLabel(weekStart) : dueWeekLabel(date).replace(/^Week of /, ""),
    previous: viewingWeek ? addDays(weekStart, -7) : addDays(date, -1),
    next: viewingWeek ? addDays(weekStart, 7) : addDays(date, 1),
    current: today,
    currentWeek: mondayOf(today),
    store: filters.store && filters.store !== "all" ? filters.store : "",
    position,
    query: personText,
    personLabel: !staffIds
      ? personText || "All People"
      : staffIds.size === 0
        ? "No People"
        : staff
            .filter((person) => staffIds.has(person.id))
            .map((person) => person.name)
            .join(", ") || "No People",
    peopleChoices: staff
      .map((person) => ({
        id: person.id,
        name: person.name,
        storeNumber: stores.find((store) => store.id === person.storeId)?.number ?? "",
      }))
      .sort((a, b) => a.storeNumber.localeCompare(b.storeNumber) || a.name.localeCompare(b.name)),
    selectedStores: stores.map((store) => store.number),
    canEdit: allows(who, "edit_development"),
    canManageRoster: allows(who, "edit_development") && allows(who, "roster_import"),
    tasks: sortTaskLabels((await prisma.developmentTask.findMany()).map((task) => task.label)),
    canChooseStores: choices.length > 1,
    stores: choices.map((store) => store.number),
    positionOptions: [...new Set(staff.map((person) => linkedPosition(person)).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, "en", { sensitivity: "base" }),
    ),
    storeChoices: choices.map((store) => ({ id: store.id, number: store.number })),
    weekChoices: weekChoices(mondayOf(todayIso()), 1, 4),
    roster: (
      await prisma.staff.findMany({
        where: {
          storeId: { in: choices.map((store) => store.id) },
          active: true,
          ...visibleLinkedWhere(Boolean(filters.showInactive)),
        },
        include: { employee: { select: { position: true } }, store: { select: { number: true } } },
      })
    )
      .map((person) => ({
        id: person.id,
        name: person.name,
        storeId: person.storeId,
        storeNumber: person.store.number,
        position: linkedPosition(person),
      }))
      .sort((a, b) => a.storeNumber.localeCompare(b.storeNumber) || a.name.localeCompare(b.name, "en", { sensitivity: "base" })),
    sections,
  };
}

export async function saveDevelopmentWeek(weekStart: string, formData: FormData) {
  const who = await access();
  assertPermission(who, "edit_development");
  const start = isIsoDate(weekStart) ? weekStart : mondayOf(weekStart);
  const bucket = mondayOf(start);
  const taskLabels = new Set((await prisma.developmentTask.findMany()).map((task) => task.label));
  const sections = new Map<string, { notes: string; people: { id: string; hours: string; trainingNeeded: string; comments: string }[] }>();
  for (const [key, value] of formData.entries()) {
    const text = String(value);
    if (key.startsWith("notes:")) {
      const storeId = key.slice("notes:".length);
      const current = sections.get(storeId) ?? { notes: "", people: [] };
      current.notes = text.slice(0, 2000);
      sections.set(storeId, current);
    } else if (key.startsWith("hours:") || key.startsWith("training:") || key.startsWith("comments:")) {
      const match = /^(hours|training|comments):(entry|staff):([^:]+)$/.exec(key);
      if (!match) continue;
      const [, kind, target, targetId] = match;
      const staff =
        target === "staff"
          ? await prisma.staff.findUnique({ where: { id: targetId } })
          : (await prisma.developmentEntry.findUnique({ where: { id: targetId }, include: { staff: true } }))?.staff ?? null;
      if (!staff || !seesStoreId(who, staff.storeId)) continue;
      const current = sections.get(staff.storeId) ?? { notes: "", people: [] };
      const rowKey = `${target}:${targetId}`;
      let person = current.people.find((item) => item.id === rowKey);
      if (!person) {
        person = { id: rowKey, hours: "", trainingNeeded: "", comments: "" };
        current.people.push(person);
      }
      if (kind === "hours") {
        const converted = convertHours(text);
        person.hours = converted.converted ? converted.hours : "";
      } else if (kind === "training") person.trainingNeeded = taskLabels.has(text) ? text : "";
      else person.comments = text.slice(0, 2000);
      sections.set(staff.storeId, current);
    }
  }
  for (const [storeId, section] of sections) {
    if (!seesStoreId(who, storeId)) continue;
    const week = await prisma.developmentWeek.upsert({
      where: { storeId_weekStart: { storeId, weekStart: bucket } },
      create: { storeId, weekStart: bucket, date: bucket, notes: section.notes },
      update: { notes: section.notes, date: bucket },
    });
    for (const person of section.people) {
      const [target, targetId] = person.id.split(":");
      const blank = !person.hours && !person.trainingNeeded && !person.comments;
      const requestedDate = String(formData.get(`date:${target}:${targetId}`) || "");
      const activityDate = isIsoDate(requestedDate) ? requestedDate : start;
      const activityWeek = activityDate === start
        ? week
        : await prisma.developmentWeek.upsert({
            where: { storeId_weekStart: { storeId, weekStart: mondayOf(activityDate) } },
            create: { storeId, weekStart: mondayOf(activityDate), date: mondayOf(activityDate) },
            update: { date: mondayOf(activityDate) },
          });
      if (target === "entry") {
        if (blank) {
          await prisma.developmentEntry.deleteMany({ where: { id: targetId } });
          continue;
        }
        await prisma.developmentEntry.updateMany({
          where: { id: targetId },
          data: {
            weekId: activityWeek.id,
            date: activityDate,
            hours: person.hours,
            trainingNeeded: person.trainingNeeded,
            comments: person.comments,
          },
        });
        continue;
      }
      if (blank) continue;
      await prisma.developmentEntry.create({
        data: {
          weekId: activityWeek.id,
          staffId: targetId,
          date: activityDate,
          hours: person.hours,
          trainingNeeded: person.trainingNeeded,
          comments: person.comments,
        },
      });
    }
  }
}

export async function copyDevelopmentWeek(date: string, storeNumbers: string[]) {
  const who = await access();
  assertPermission(who, "edit_development");
  const targetMonday = mondayOf(isIsoDate(date) ? date : mondayOf(date));
  const sourceMonday = addDays(targetMonday, -7);
  const sourceEnd = addDays(sourceMonday, 6);
  const targetEnd = addDays(targetMonday, 6);
  const stores = await prisma.store.findMany({ where: { number: { in: storeNumbers } } });
  for (const store of stores) {
    if (!seesStoreId(who, store.id)) continue;
    const source = await prisma.developmentEntry.findMany({
      where: {
        date: { gte: sourceMonday, lte: sourceEnd },
        OR: [{ staff: { storeId: store.id } }, { staffId: null, week: { storeId: store.id } }],
      },
    });
    const week = await prisma.developmentWeek.upsert({
      where: { storeId_weekStart: { storeId: store.id, weekStart: targetMonday } },
      create: { storeId: store.id, weekStart: targetMonday, date: targetMonday },
      update: { date: targetMonday },
    });
    await prisma.developmentEntry.deleteMany({
      where: {
        date: { gte: targetMonday, lte: targetEnd },
        OR: [{ staff: { storeId: store.id } }, { staffId: null, week: { storeId: store.id } }],
      },
    });
    if (source.length) {
      await prisma.developmentEntry.createMany({
        data: source.map((entry) => ({
          weekId: week.id,
          staffId: entry.staffId,
          hours: entry.hours,
          trainingNeeded: entry.trainingNeeded,
          comments: entry.comments,
          date: addDays(entry.date, 7),
        })),
      });
    }
  }
}

export async function listDevelopmentTasks() {
  const who = await access();
  if (!isFullAdmin(who)) redirect("/");
  const tasks = await prisma.developmentTask.findMany();
  return tasks.sort((a, b) => a.label.localeCompare(b.label, "en", { sensitivity: "base" }));
}

export async function addDevelopmentTask(label: string) {
  const who = await access();
  if (!isFullAdmin(who)) throw new Error("Only an admin can change development activity options.");
  const name = label.trim();
  if (!name) throw new Error("Enter a name.");
  const last = await prisma.developmentTask.findFirst({ orderBy: { sortOrder: "desc" } });
  await prisma.developmentTask.create({ data: { label: name.slice(0, 80), sortOrder: (last?.sortOrder ?? 0) + 1 } });
}

export async function renameDevelopmentTask(id: string, label: string) {
  const who = await access();
  if (!isFullAdmin(who)) throw new Error("Only an admin can change development activity options.");
  const name = label.trim();
  if (!name) throw new Error("Enter a name.");
  const current = await prisma.developmentTask.findUnique({ where: { id } });
  if (!current) throw new Error("That option is no longer on the list.");
  if (current.label === name) return;
  await prisma.developmentTask.update({ where: { id }, data: { label: name.slice(0, 80) } });
  await prisma.developmentEntry.updateMany({ where: { trainingNeeded: current.label }, data: { trainingNeeded: name.slice(0, 80) } });
}

export async function removeDevelopmentTask(id: string) {
  const who = await access();
  if (!isFullAdmin(who)) throw new Error("Only an admin can change development activity options.");
  await prisma.developmentTask.delete({ where: { id } });
}

export async function developmentCsv(filters: {
  week?: string;
  date?: string;
  store?: string;
  storeNumbers?: string[];
  none?: boolean;
  position?: string;
  query?: string;
  staffIds?: string[] | null;
  includeEmpty?: boolean;
  statuses?: string[] | null;
  activities?: string[] | null;
  typeLabel?: string;
  span?: "day" | "week";
  allDates?: boolean;
  from?: string;
  to?: string;
}) {
  const data = await getDevelopment(filters);
  const singlePerson = filters.staffIds?.length === 1;
  const rows = singlePerson
    ? [["Activity", "Hours", "Comments", "Date"]]
    : [["Restaurant", "Person", "Position", "Activity", "Hours", "Comments", "Date"]];
  for (const store of data.sections) {
    for (const person of store.people) {
      if (filters.activities && !filters.activities.includes(person.trainingNeeded)) continue;
      const hasWork = Boolean(person.hours || person.trainingNeeded || person.comments);
      const status = hasWork ? "Has Work" : "No Work";
      if (filters.statuses) {
        if (filters.statuses.length === 0) continue;
        if (!filters.statuses.includes(status)) continue;
      } else {
        if (!filters.includeEmpty && !hasWork) continue;
        if (filters.includeEmpty && !hasWork && !person.active) continue;
      }
      rows.push(
        singlePerson
          ? [person.trainingNeeded || "No activity", person.hours || "No hours", person.comments || "", listDate(person.date)]
          : [store.number, person.name || "—", person.position, person.trainingNeeded || "No activity", person.hours || "No hours", person.comments || "", listDate(person.date)],
      );
    }
    if (!singlePerson && !filters.activities) {
      for (const note of store.noteEntries) {
        rows.push(["Store note", store.number, "", note.notes, "", "", listDate(note.date)]);
      }
    }
  }
  const span = data.selectedStores.length === 1 ? data.selectedStores[0] : data.selectedStores.length ? "selected-stores" : "no-stores";
  const restaurants = filters.none
    ? "None"
    : data.store
      ? data.store
      : requestedStoreList(filters.storeNumbers)
        ? data.selectedStores.join(", ") || "None"
        : "All Restaurants";
  return {
    filename: `development-${span}-${data.date}.csv`,
    csv: toCsv(rows),
    restaurants,
    filters: [
      ...(filters.typeLabel ? [`Type: ${filters.typeLabel}`] : []),
      `Date: ${filters.allDates ? "All Dates" : filters.from && filters.to ? `${filters.from} to ${filters.to}` : data.label}`,
      filters.activities
        ? `Activity: ${filters.activities.length === 0 ? "No Activities" : filters.activities.join(", ")}`
        : "Activity: All Activities",
      `Person: ${data.personLabel}`,
      `Position: ${data.position || "All Positions"}`,
      filters.includeEmpty ? "Rows: Everyone" : "Rows: With Work",
      `Status: ${!filters.statuses ? "All Statuses" : filters.statuses.length === 0 ? "No Statuses" : filters.statuses.join(", ")}`,
    ],
    splitPeople: (filters.staffIds?.length ?? 0) >= 2,
  };
}

function requestedStoreList(stores: string[] | undefined) {
  return Boolean(stores && stores.length > 0);
}

export function developmentPdf(file: { csv: string; filename: string; restaurants: string; filters: string[]; splitPeople?: boolean }) {
  const parsed = parseCsv(file.csv);
  const headers = parsed[0] ?? [];
  const rows = parsed.slice(1);
  const bytes = renderReportPdf({
    title: "Development",
    restaurants: file.restaurants,
    filters: file.filters,
    headers,
    rows,
    sections: reportPdfSections(headers, rows, { splitPeople: file.splitPeople }),
  });
  return { filename: file.filename.replace(/\.csv$/, ".pdf"), bytes };
}

function developmentEntryFields(hoursText: string, trainingNeeded: string, commentsText: string, tasks: Set<string>) {
  const converted = convertHours(hoursText);
  if (hoursText.trim() && !converted.converted) throw new Error("Choose hours from the list.");
  const hours = converted.hours;
  const activity = tasks.has(trainingNeeded) ? trainingNeeded : "";
  const comments = commentsText.trim().slice(0, 2000);
  if (!hours && !activity && !comments) throw new Error("Enter hours, a development activity, or a comment.");
  return { hours, trainingNeeded: activity, comments };
}

async function developmentStoreAndTrainer(who: Access, storeId: string, staffId: string) {
  const store = await prisma.store.findUnique({ where: { id: storeId } });
  if (!store || !seesStoreId(who, store.id)) throw new Error("Choose a restaurant.");
  if (!staffId) return { store, staff: null };
  const staff = await prisma.staff.findUnique({ where: { id: staffId } });
  if (!staff || !staff.active || staff.storeId !== store.id || !seesStoreId(who, staff.storeId)) {
    throw new Error("Choose a person on the roster.");
  }
  return { store, staff };
}

export async function addDevelopmentWork(input: {
  staffId?: string;
  storeId?: string;
  weekStart?: string;
  date?: string;
  hours: string;
  trainingNeeded: string;
  comments: string;
  weeks?: number;
}) {
  const who = await access();
  assertPermission(who, "edit_development");
  const requestedStaff = input.staffId?.trim() ?? "";
  const staff = requestedStaff ? await prisma.staff.findUnique({ where: { id: requestedStaff } }) : null;
  if (requestedStaff && (!staff || !staff.active || !seesStoreId(who, staff.storeId))) {
    throw new Error("Choose a person on the roster.");
  }
  const storeId = staff?.storeId || input.storeId || "";
  const store = await prisma.store.findUnique({ where: { id: storeId } });
  if (!store || !seesStoreId(who, store.id)) throw new Error("Choose a restaurant.");
  const tasks = new Set((await prisma.developmentTask.findMany()).map((task) => task.label));
  const fields = developmentEntryFields(input.hours, input.trainingNeeded, input.comments, tasks);
  const count = input.weeks ?? 1;
  if (!Number.isInteger(count) || count < 1 || count > 52) throw new Error("Enter a number of weeks from 1 to 52.");
  const start = input.date || input.weekStart || "";
  if (!developmentDateAllowed(start)) throw new Error("Choose a date from last week through four weeks ahead.");
  for (let offset = 0; offset < count; offset += 1) {
    const activityDate = addDays(start, offset * 7);
    const weekStart = mondayOf(activityDate);
    const week = await prisma.developmentWeek.upsert({
      where: { storeId_weekStart: { storeId: store.id, weekStart } },
      create: { storeId: store.id, weekStart, date: weekStart },
      update: { date: weekStart },
    });
    await prisma.developmentEntry.create({
      data: { weekId: week.id, staffId: staff?.id ?? null, ...fields, date: activityDate },
    });
  }
  return { weeks: count, weekStart: mondayOf(start), date: start };
}

export async function updateDevelopmentEntry(
  id: string,
  input: { storeId: string; staffId?: string; date: string; hours: string; trainingNeeded: string; comments: string },
) {
  const who = await access();
  assertPermission(who, "edit_development");
  const entry = await prisma.developmentEntry.findUnique({ where: { id }, include: { week: true } });
  if (!entry || !seesStoreId(who, entry.week.storeId)) throw new Error("That activity is no longer on the week.");
  if (!developmentDateAllowed(input.date)) throw new Error("Choose a date from last week through four weeks ahead.");
  const { store, staff } = await developmentStoreAndTrainer(who, input.storeId, input.staffId?.trim() ?? "");
  const tasks = new Set((await prisma.developmentTask.findMany()).map((task) => task.label));
  const fields = developmentEntryFields(input.hours, input.trainingNeeded, input.comments, tasks);
  const weekStart = mondayOf(input.date);
  const week = await prisma.developmentWeek.upsert({
    where: { storeId_weekStart: { storeId: store.id, weekStart } },
    create: { storeId: store.id, weekStart, date: weekStart },
    update: { date: weekStart },
  });
  await prisma.developmentEntry.update({
    where: { id: entry.id },
    data: { weekId: week.id, staffId: staff?.id ?? null, date: input.date, ...fields },
  });
  return { id: entry.id, date: input.date };
}

export async function deleteDevelopmentEntry(id: string) {
  const who = await access();
  assertPermission(who, "edit_development");
  const entry = await prisma.developmentEntry.findUnique({ where: { id }, include: { week: true } });
  if (!entry || !seesStoreId(who, entry.week.storeId)) throw new Error("That activity is no longer on the week.");
  await prisma.developmentEntry.delete({ where: { id: entry.id } });
}

async function requireRosterEditor() {
  const who = await access();
  assertPermission(who, "edit_development");
  assertPermission(who, "roster_import");
  return who;
}

function rosterName(name: string) {
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (trimmed.length < 2) throw new Error("Enter a name.");
  return trimmed.slice(0, 80);
}

function rosterPosition(position: string) {
  const canonical = developmentPosition(position);
  if (!canonical) throw new Error("Choose a position.");
  return canonical;
}

async function assertUniquePerson(storeId: string, name: string, exceptId?: string) {
  const key = personKey(name);
  const people = await prisma.staff.findMany({ where: { storeId } });
  const match = people.find((person) => person.id !== exceptId && personKey(person.name) === key);
  if (!match) return;
  const store = await prisma.store.findUnique({ where: { id: storeId } });
  throw new Error(`${match.name} is already at ${store?.number ?? "this restaurant"}.`);
}

export async function addDevelopmentPerson(input: { storeId: string; name: string; position: string }) {
  const who = await requireRosterEditor();
  if (!seesStoreId(who, input.storeId)) throw new Error("Choose a restaurant you can open.");
  const store = await prisma.store.findUnique({ where: { id: input.storeId } });
  if (!store) throw new Error("Choose a restaurant.");
  const name = rosterName(input.name);
  const position = rosterPosition(input.position);
  const key = personKey(name);
  const people = await prisma.staff.findMany({ where: { storeId: store.id } });
  const match = people.find((person) => personKey(person.name) === key);
  if (match?.active) throw new Error(`${match.name} is already at ${store.number}.`);
  const saved = match
    ? await prisma.staff.update({
        where: { id: match.id },
        data: {
          name,
          position,
          isGm: position === "General Manager",
          isTrainer: true,
          qualified: true,
          active: true,
        },
      })
    : await prisma.staff.create({
        data: {
          storeId: store.id,
          name,
          position,
          isGm: position === "General Manager",
          isTrainer: true,
          qualified: true,
          rosterSource: "manual",
          active: true,
          isSample: false,
        },
      });
  await linkEmployees();
  return match ? Object.assign(saved, { restored: true as const }) : saved;
}

export async function updateDevelopmentPerson(
  id: string,
  input: { storeId: string; name: string; position: string },
) {
  const who = await requireRosterEditor();
  const current = await prisma.staff.findUnique({ where: { id } });
  if (!current) throw new Error("That person is not on the roster.");
  if (!seesStoreId(who, current.storeId) || !seesStoreId(who, input.storeId)) {
    throw new Error("Choose a restaurant you can open.");
  }
  const store = await prisma.store.findUnique({ where: { id: input.storeId } });
  if (!store) throw new Error("Choose a restaurant.");
  const name = rosterName(input.name);
  const position = rosterPosition(input.position);
  await assertUniquePerson(store.id, name, current.id);
  return prisma.staff.update({
    where: { id: current.id },
    data: {
      storeId: store.id,
      name,
      position,
      isGm: position === "General Manager",
      isTrainer: true,
      qualified: true,
    },
  });
}

export async function deactivateDevelopmentPerson(id: string) {
  const who = await requireRosterEditor();
  const current = await prisma.staff.findUnique({ where: { id } });
  if (!current) throw new Error("That person is not on the roster.");
  if (!seesStoreId(who, current.storeId)) throw new Error("Choose a restaurant you can open.");
  if (!current.active) return current;
  return prisma.staff.update({
    where: { id: current.id },
    data: current.rosterSource === "roster" ? { active: false, rosterSource: "manual" } : { active: false },
  });
}

export async function syncTrainersFromEmployeeRoster() {
  const employees = await prisma.employee.findMany({
    include: { store: { select: { number: true } } },
  });
  const staff = await prisma.staff.findMany();
  const addedByStore = new Map<string, number>();
  let added = 0;
  let updated = 0;
  let removed = 0;
  let positionsFixed = 0;
  const nameCount = new Map<string, number>();
  for (const employee of employees) {
    const key = `${employee.storeId}\n${personKey(employee.name)}`;
    nameCount.set(key, (nameCount.get(key) ?? 0) + 1);
  }
  const touched = new Set<string>();

  function rosterStaffFor(employee: { id: string; storeId: string; name: string }) {
    const linked = staff.filter((person) => person.employeeId === employee.id && person.rosterSource === "roster");
    if (linked.length === 1) return linked[0];
    const key = personKey(employee.name);
    const named = staff.filter(
      (person) => person.storeId === employee.storeId && person.rosterSource === "roster" && personKey(person.name) === key,
    );
    return named.length === 1 ? named[0] : undefined;
  }

  function manualMatch(employee: { id: string; storeId: string; name: string }) {
    const key = personKey(employee.name);
    return staff.some(
      (person) =>
        person.rosterSource !== "roster" &&
        (person.employeeId === employee.id || (person.storeId === employee.storeId && personKey(person.name) === key)),
    );
  }

  for (const employee of employees) {
    if (!personKey(employee.name)) continue;
    const ambiguous = (nameCount.get(`${employee.storeId}\n${personKey(employee.name)}`) ?? 0) > 1;
    const linkedRoster = staff.some((person) => person.employeeId === employee.id && person.rosterSource === "roster");
    if (manualMatch(employee)) continue;
    if (ambiguous && !linkedRoster) continue;
    const mapped = rosterTrainerPosition(employee.position);
    const target = rosterStaffFor(employee);
    if (!employee.active || !mapped) {
      if (target?.active) {
        await prisma.staff.update({ where: { id: target.id }, data: { active: false } });
        target.active = false;
        removed += 1;
      }
      if (target) touched.add(target.id);
      continue;
    }
    const data = {
      name: employee.name.trim().replace(/\s+/g, " ").slice(0, 80),
      position: mapped,
      isGm: mapped === "General Manager",
      isTrainer: true,
      qualified: true,
      active: true,
      employeeId: employee.id,
    };
    if (!target) {
      const created = await prisma.staff.create({
        data: { storeId: employee.storeId, rosterSource: "roster", isSample: false, ...data },
      });
      staff.push(created);
      touched.add(created.id);
      added += 1;
      addedByStore.set(employee.store.number, (addedByStore.get(employee.store.number) ?? 0) + 1);
      continue;
    }
    touched.add(target.id);
    const changed =
      target.name !== data.name ||
      target.position !== data.position ||
      target.isGm !== data.isGm ||
      !target.active ||
      target.employeeId !== data.employeeId ||
      !target.isTrainer ||
      !target.qualified;
    if (!changed) continue;
    await prisma.staff.update({ where: { id: target.id }, data });
    Object.assign(target, data);
    updated += 1;
  }

  for (const person of staff) {
    if (person.rosterSource !== "roster" || !person.active || touched.has(person.id)) continue;
    const employee = person.employeeId ? employees.find((row) => row.id === person.employeeId) : undefined;
    const named = employees.filter((row) => row.storeId === person.storeId && personKey(row.name) === personKey(person.name));
    if (!employee && named.length > 1) continue;
    const match = employee ?? (named.length === 1 ? named[0] : undefined);
    const mapped = match ? rosterTrainerPosition(match.position) : null;
    if (match?.active && mapped) continue;
    await prisma.staff.update({ where: { id: person.id }, data: { active: false } });
    person.active = false;
    removed += 1;
  }

  const validPosition = new Set<string>(TRAINER_POSITION_ORDER);
  for (const person of staff) {
    if (!person.active) continue;
    const employee = person.employeeId ? employees.find((row) => row.id === person.employeeId) : undefined;
    const fromEmployee = employee?.active ? rosterTrainerPosition(employee.position) : null;
    const valid = validPosition.has(person.position);
    const next = !valid
      ? fromEmployee ?? rosterTrainerPosition(person.position)
      : person.rosterSource === "csv" && fromEmployee && fromEmployee !== person.position
        ? fromEmployee
        : null;
    if (!next || next === person.position) continue;
    await prisma.staff.update({
      where: { id: person.id },
      data: { position: next, isGm: next === "General Manager" },
    });
    person.position = next;
    person.isGm = next === "General Manager";
    positionsFixed += 1;
  }

  return {
    added,
    updated,
    removed,
    positionsFixed,
    byStore: [...addedByStore.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([store, count]) => ({ store, added: count })),
  };
}

export async function restoreDevelopmentPerson(id: string) {
  const who = await requireRosterEditor();
  const current = await prisma.staff.findUnique({ where: { id } });
  if (!current) throw new Error("That person is not on the roster.");
  if (!seesStoreId(who, current.storeId)) throw new Error("Choose a restaurant you can open.");
  await assertUniquePerson(current.storeId, current.name, current.id);
  if (current.active) return current;
  return prisma.staff.update({
    where: { id: current.id },
    data: { active: true, isTrainer: true, qualified: true },
  });
}
