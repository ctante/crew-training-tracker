import { redirect } from "next/navigation";
import { access, allows, canSeeManyStores, isFullAdmin, visibleStoreNumbers } from "./access";
import { parseCsv, toCsv } from "./csv";
import { renderReportPdf, reportPdfSections, type PdfRowGroup } from "./pdf-report";
import { SECTION_TITLES, type SectionId } from "./constants";
import { prisma } from "./db";
import { mapJobTitle, onActiveRoster, visibleLinkedWhere } from "./employees";
import { daysBetween, selectReportStores, sessionWindow, todayIso } from "./format";
import { activeTrainingPaths, onTrainingPaths, parseTrainingPath, summarize, trainingPaths, type TrainingPath } from "./progress";

export const REPORTS = ["completion", "overdue", "trainers", "time", "path", "modules", "schedule", "development"] as const;
export type ReportKind = (typeof REPORTS)[number];

export function emptyTrainingExport(typeLabel: string, reportLabel: string) {
  const headers = ["Restaurant", "Person", "Module", "Status", "Date"];
  const filters = [`Type: ${typeLabel}`, "Modules: None yet"];
  const csv = toCsv([headers]);
  const bytes = renderReportPdf({
    title: reportLabel,
    restaurants: "None",
    filters,
    headers,
    rows: [],
  });
  const slug = typeLabel.toLowerCase().replaceAll(" ", "-");
  return {
    title: reportLabel,
    restaurants: "None",
    filters,
    headers,
    rows: [] as string[][],
    csv,
    filename: `${slug}-report.csv`,
    pdfFilename: `${slug}-report.pdf`,
    bytes,
  };
}

export type CompletionRow = {
  storeNumber: string;
  trainees: number;
  average: number;
  completed: number;
  inProgress: number;
  overdueSessions: number;
};

export type CountRow = {
  storeNumber: string;
  label: string;
  count: number;
};

export type TimeRow = {
  storeNumber: string;
  traineeName: string;
  startDate: string;
  foundationDone: string;
  pathDone: string;
  daysToFoundation: number | null;
  daysToPath: number | null;
  kind: "trainee" | "store" | "total";
};

export type PathNeedRow = {
  storeNumber: string;
  traineeName: string;
  startDate: string;
  foundationPercent: number;
};

export type ModuleReportRow = {
  section: SectionId;
  sectionTitle: string;
  name: string;
  sortOrder: number;
  eligible: number;
  completed: number;
  notCompleted: number;
  scheduled: number;
  overdue: number;
  percent: number;
  completedNames: string[];
  openNames: string[];
};

type TraineeBundle = {
  id: string;
  name: string;
  startDate: string;
  status: string;
  language: string;
  path: string | null;
  secondPath: string | null;
  firstPathCompletedOn: string | null;
  storeNumber: string;
  position: string;
  paths: TrainingPath[];
  scheduleComplete: boolean;
  rosterActive: boolean;
  percent: number;
  foundationDone: string;
  foundationPercent: number;
  pathDone: string;
  onService: boolean;
  onProduction: boolean;
  serviceDone: string;
  productionDone: string;
  overdue: { trainerName: string; date: string; sortOrder: number; moduleName: string; sectionTitle: string }[];
  completedInRange: { trainerName: string; date: string; sortOrder: number; moduleName: string; sectionTitle: string }[];
};

function asSection(value: string): SectionId {
  if (value === "ORIENTATION" || value === "SERVICE" || value === "PRODUCTION") return value;
  return "FOUNDATION";
}

function sectionOnPath(section: SectionId, paths: TrainingPath[]): boolean {
  if (section === "ORIENTATION" || section === "FOUNDATION") return true;
  return paths.includes(section as TrainingPath);
}

function pathCompletionDate(
  snaps: { section: SectionId; completed: boolean; completedDate: string | null }[],
  path: TrainingPath,
  held: TrainingPath[],
  firstPath: TrainingPath | null,
  trainee: { firstPathCompletedOn: string | null; enrollments: { path: string; completedOn: string | null }[] },
): string {
  if (!held.includes(path)) return "";
  const required = snaps.filter((row) =>
    firstPath === path
      ? row.section === "ORIENTATION" || row.section === "FOUNDATION" || row.section === path
      : row.section === path,
  );
  if (required.length === 0 || required.some((row) => !row.completed)) return "";
  const stored =
    trainee.enrollments.find((row) => row.path === path)?.completedOn ||
    (firstPath === path ? trainee.firstPathCompletedOn : "");
  if (stored && /^\d{4}-\d{2}-\d{2}$/.test(stored)) return stored;
  return (
    required
      .map((row) => row.completedDate)
      .filter((date): date is string => Boolean(date))
      .sort()
      .at(-1) ?? ""
  );
}

function completedDateCell(iso: string, onPath: boolean): string {
  if (!onPath) return "—";
  return iso ? listDate(iso) : "—";
}

function traineeHasModule(
  trainee: { language: string; modules: { module: { archived: boolean; language: string; sortOrder: number; section: string } }[] },
  paths: TrainingPath[],
  orders: Set<number>,
) {
  return trainee.modules.some(
    (row) =>
      !row.module.archived &&
      row.module.language === trainee.language &&
      orders.has(row.module.sortOrder) &&
      sectionOnPath(asSection(row.module.section), paths),
  );
}

const LIST_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type DetailLine = {
  personId: string;
  storeNumber: string;
  person: string;
  position: string;
  sectionTitle: string;
  moduleName: string;
  status: string;
  date: string;
  trainer: string;
  sortOrder: number;
};

export function listDate(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [year, month, day] = iso.split("-");
  return `${LIST_MONTHS[Number(month) - 1]} ${Number(day)}, ${year}`;
}

function personMarks(row: TraineeBundle) {
  const statuses: string[] = [];
  if (row.paths.length === 0) statuses.push("Needs a Path");
  else if (row.scheduleComplete) statuses.push("Completed");
  else statuses.push("In Progress");
  if (row.overdue.length) statuses.push("Overdue");
  if (row.status === "PAUSED") statuses.push("Paused");
  let date = "In progress";
  if (row.scheduleComplete) date = row.pathDone ? listDate(row.pathDone) : "No date recorded";
  else if (row.paths.length === 0) date = row.foundationDone ? listDate(row.foundationDone) : "Needs a path";
  else if (row.foundationDone) date = listDate(row.foundationDone);
  else if (row.overdue.length) date = listDate([...row.overdue].map((item) => item.date).sort()[0]);
  return { statuses, date };
}

function moduleMark(completed: boolean, completedDate: string | null, scheduledDate: string | null, today: string) {
  if (completed) return { status: "Completed", date: completedDate ? listDate(completedDate) : "No date recorded" };
  if (scheduledDate && scheduledDate < today) return { status: "Overdue", date: listDate(scheduledDate) };
  if (scheduledDate) return { status: "Scheduled", date: listDate(scheduledDate) };
  return { status: "Not Completed", date: "Not completed" };
}

function average(values: number[]): number | null {
  if (!values.length) return null;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

export async function getReports(filters: {
  storeNumbers: string[];
  entireOrg: boolean;
  none?: boolean;
  range?: string;
  from?: string;
  to?: string;
  showInactive?: boolean;
  query?: string;
  path?: string;
  position?: string;
  moduleSortOrders?: number[] | null;
  personIds?: string[] | null;
  statuses?: string[] | null;
}) {
  const who = await access();
  if (!allows(who, "reports")) redirect("/");
  const today = todayIso();
  const window =
    !filters.range || filters.range === "all"
      ? { range: "all" as const, start: "1970-01-01", end: "2999-12-31" }
      : sessionWindow(today, filters.range, filters.from, filters.to);
  const allStores = await prisma.store.findMany({ orderBy: { number: "asc" } });
  const allowed = visibleStoreNumbers(who);
  const known = allStores.map((store) => store.number).filter((number) => !allowed || allowed.includes(number));
  const selected = selectReportStores({
    role: canSeeManyStores(who) ? "admin" : "store",
    ownStore: canSeeManyStores(who) ? undefined : visibleStoreNumbers(who)?.[0],
    requested: filters.storeNumbers,
    entireOrg: filters.entireOrg,
    none: filters.none,
    known,
  });
  const personText = (filters.query ?? "").trim();
  const personQuery = personText.toLowerCase();
  const personIds = filters.personIds ? new Set(filters.personIds) : null;
  const statusFilter = filters.statuses ? [...filters.statuses] : null;
  const pathFilter = filters.path && filters.path !== "all" ? filters.path : "";
  const positionFilter = filters.position && filters.position !== "all" ? filters.position : "";
  const moduleOrders = filters.moduleSortOrders ? new Set(filters.moduleSortOrders) : null;
  const rangeIsAll = !filters.range || filters.range === "all";
  const fetched = await prisma.trainee.findMany({
    where: { store: { number: { in: selected } }, ...visibleLinkedWhere(Boolean(filters.showInactive)) },
    include: { store: true, employee: { select: { active: true } }, modules: { include: { module: true } }, enrollments: true },
    orderBy: [{ store: { number: "asc" } }, { name: "asc" }],
  });
  const trainees = fetched.filter((trainee) => {
    if (personIds && !personIds.has(trainee.id)) return false;
    if (personQuery && !trainee.name.toLowerCase().includes(personQuery)) return false;
    if (positionFilter && mapJobTitle(trainee.position) !== positionFilter) return false;
    const paths = activeTrainingPaths(trainee.path, trainee.secondPath);
    if (pathFilter === "none" && paths.length > 0) return false;
    if ((pathFilter === "SERVICE" || pathFilter === "PRODUCTION") && !paths.includes(pathFilter)) return false;
    if (moduleOrders && !traineeHasModule(trainee, paths, moduleOrders)) return false;
    return true;
  });
  const bundles: TraineeBundle[] = trainees.map((trainee) => {
    const paths = activeTrainingPaths(trainee.path, trainee.secondPath);
    const visible = trainee.modules.filter(
      (row) => row.module.language === trainee.language && !row.module.archived,
    );
    const snaps = visible.map((row) => ({
      sortOrder: row.module.sortOrder,
      section: asSection(row.module.section),
      name: row.module.name,
      timeMinutes: row.module.timeMinutes,
      completed: row.completed,
      completedDate: row.completedDate,
      scheduledDate: row.scheduledDate,
      trainerLabel: row.trainerLabel,
    }));
    const progress = summarize(snaps, { startDate: trainee.startDate, status: trainee.status, today, paths });
    const foundation = summarize(
      snaps.filter((row) => row.section === "FOUNDATION"),
      { startDate: trainee.startDate, status: trainee.status, today, paths: [] },
    );
    const foundationDates = snaps
      .filter((row) => row.section === "FOUNDATION" && row.completed && row.completedDate)
      .map((row) => row.completedDate as string)
      .sort();
    const foundationDone =
      foundation.total > 0 && foundation.completed === foundation.total ? foundationDates.at(-1) ?? "" : "";
    const scheduleComplete = paths.length > 0 && progress.total > 0 && progress.completed === progress.total;
    const rosterActive = onActiveRoster(trainee);
    const pathDone = trainee.firstPathCompletedOn || (scheduleComplete ? progress.lastCompletedDate ?? "" : "");
    const held = trainingPaths(trainee.path, trainee.secondPath);
    const firstPath = parseTrainingPath(trainee.path);
    const serviceDone = pathCompletionDate(snaps, "SERVICE", held, firstPath, trainee);
    const productionDone = pathCompletionDate(snaps, "PRODUCTION", held, firstPath, trainee);
    const onPath = (section: SectionId) => sectionOnPath(section, paths);
    return {
      id: trainee.id,
      name: trainee.name,
      startDate: trainee.startDate,
      status: trainee.status,
      language: trainee.language,
      path: trainee.path,
      secondPath: trainee.secondPath,
      firstPathCompletedOn: trainee.firstPathCompletedOn,
      storeNumber: trainee.store.number,
      position: mapJobTitle(trainee.position),
      paths,
      scheduleComplete,
      rosterActive,
      percent: progress.percent,
      foundationDone,
      foundationPercent: foundation.percent,
      pathDone,
      onService: held.includes("SERVICE"),
      onProduction: held.includes("PRODUCTION"),
      serviceDone,
      productionDone,
      overdue: visible
        .filter(
          (row) =>
            onPath(asSection(row.module.section)) &&
            !row.completed &&
            row.scheduledDate &&
            row.scheduledDate < today,
        )
        .map((row) => ({
          trainerName: row.trainerLabel || "No trainer",
          date: row.scheduledDate!,
          sortOrder: row.module.sortOrder,
          moduleName: row.module.name,
          sectionTitle: SECTION_TITLES[trainee.language === "es" ? "es" : "en"][asSection(row.module.section)],
        })),
      completedInRange: visible
        .filter(
          (row) =>
            onPath(asSection(row.module.section)) &&
            row.completed &&
            row.completedDate &&
            row.completedDate >= window.start &&
            row.completedDate <= window.end,
        )
        .map((row) => ({
          trainerName: row.trainerLabel || "No trainer",
          date: row.completedDate!,
          sortOrder: row.module.sortOrder,
          moduleName: row.module.name,
          sectionTitle: SECTION_TITLES[trainee.language === "es" ? "es" : "en"][asSection(row.module.section)],
        })),
    };
  });

  const narrowing = Boolean(personIds || personQuery || pathFilter || positionFilter || moduleOrders);
  const completionStores = narrowing ? selected.filter((storeNumber) => bundles.some((row) => row.storeNumber === storeNumber)) : selected;
  const completion: CompletionRow[] = completionStores.map((storeNumber) => {
    const people = bundles.filter((row) => row.storeNumber === storeNumber);
    const overdueSessions = people.reduce(
      (sum, row) => sum + row.overdue.filter((session) => !moduleOrders || moduleOrders.has(session.sortOrder)).length,
      0,
    );
    const completed = people.filter((row) => row.scheduleComplete && row.rosterActive).length;
    const inactiveCompleted = people.filter((row) => row.scheduleComplete && !row.rosterActive).length;
    return {
      storeNumber,
      trainees: people.length,
      average: people.length ? Math.round(people.reduce((sum, row) => sum + row.percent, 0) / people.length) : 0,
      completed,
      inProgress: people.length - completed - inactiveCompleted,
      overdueSessions,
    };
  });
  const completionTotal: CompletionRow = {
    storeNumber: !canSeeManyStores(who)
      ? "Total"
      : selected.length === known.length
        ? isFullAdmin(who)
          ? "Entire org"
          : "Your restaurants"
        : "Selected stores",
    trainees: completion.reduce((sum, row) => sum + row.trainees, 0),
    average: bundles.length ? Math.round(bundles.reduce((sum, row) => sum + row.percent, 0) / bundles.length) : 0,
    completed: completion.reduce((sum, row) => sum + row.completed, 0),
    inProgress: completion.reduce((sum, row) => sum + row.inProgress, 0),
    overdueSessions: completion.reduce((sum, row) => sum + row.overdueSessions, 0),
  };

  const overdueByStore: CountRow[] = completion.map((row) => ({
    storeNumber: row.storeNumber,
    label: "",
    count: row.overdueSessions,
  }));
  const trainerCounts = new Map<string, CountRow>();
  for (const person of bundles) {
    for (const session of person.overdue) {
      if (moduleOrders && !moduleOrders.has(session.sortOrder)) continue;
      if (!rangeIsAll && (session.date < window.start || session.date > window.end)) continue;
      const key = `${person.storeNumber}|${session.trainerName}`;
      const current = trainerCounts.get(key) ?? {
        storeNumber: person.storeNumber,
        label: session.trainerName,
        count: 0,
      };
      current.count += 1;
      trainerCounts.set(key, current);
    }
  }
  const overdueByTrainer = [...trainerCounts.values()].sort(
    (a, b) => a.storeNumber.localeCompare(b.storeNumber) || b.count - a.count || a.label.localeCompare(b.label),
  );

  const activityCounts = new Map<string, CountRow>();
  for (const person of bundles) {
    for (const session of person.completedInRange) {
      if (moduleOrders && !moduleOrders.has(session.sortOrder)) continue;
      const key = `${person.storeNumber}|${session.trainerName}`;
      const current = activityCounts.get(key) ?? {
        storeNumber: person.storeNumber,
        label: session.trainerName,
        count: 0,
      };
      current.count += 1;
      activityCounts.set(key, current);
    }
  }
  const trainerActivity = [...activityCounts.values()].sort(
    (a, b) => a.storeNumber.localeCompare(b.storeNumber) || b.count - a.count || a.label.localeCompare(b.label),
  );

  const timeRows: TimeRow[] = [];
  for (const storeNumber of completionStores) {
    const people = bundles.filter((row) => row.storeNumber === storeNumber).filter((person) => {
      if (rangeIsAll) return true;
      const foundationInRange = Boolean(person.foundationDone) && person.foundationDone >= window.start && person.foundationDone <= window.end;
      const pathInRange = Boolean(person.pathDone) && person.pathDone >= window.start && person.pathDone <= window.end;
      return foundationInRange || pathInRange;
    });
    if (!rangeIsAll && people.length === 0) continue;
    for (const person of people) {
      timeRows.push({
        storeNumber,
        traineeName: person.name,
        startDate: person.startDate,
        foundationDone: person.foundationDone,
        pathDone: person.pathDone,
        daysToFoundation: person.foundationDone ? daysBetween(person.startDate, person.foundationDone) : null,
        daysToPath: person.pathDone ? daysBetween(person.startDate, person.pathDone) : null,
        kind: "trainee",
      });
    }
    const foundationDays = people
      .map((person) => (person.foundationDone ? daysBetween(person.startDate, person.foundationDone) : null))
      .filter((value): value is number => value !== null);
    const pathDays = people
      .map((person) => (person.pathDone ? daysBetween(person.startDate, person.pathDone) : null))
      .filter((value): value is number => value !== null);
    timeRows.push({
      storeNumber,
      traineeName: "Store average",
      startDate: "",
      foundationDone: "",
      pathDone: "",
      daysToFoundation: average(foundationDays),
      daysToPath: average(pathDays),
      kind: "store",
    });
  }
  const allFoundation = timeRows
    .filter((row) => row.kind === "trainee" && row.daysToFoundation !== null)
    .map((row) => row.daysToFoundation as number);
  const allPath = timeRows
    .filter((row) => row.kind === "trainee" && row.daysToPath !== null)
    .map((row) => row.daysToPath as number);
  timeRows.push({
    storeNumber: completionTotal.storeNumber,
    traineeName: "Combined average",
    startDate: "",
    foundationDone: "",
    pathDone: "",
    daysToFoundation: average(allFoundation),
    daysToPath: average(allPath),
    kind: "total",
  });

  const catalog = await prisma.module.findMany({
    where: { archived: false },
    orderBy: [{ sortOrder: "asc" }, { language: "asc" }],
  });
  const moduleStats = new Map<string, ModuleReportRow>();
  const moduleChoices: { section: SectionId; sectionTitle: string; sortOrder: number; name: string }[] = [];
  const seenModules = new Set<string>();
  for (const item of catalog) {
    const section = asSection(item.section);
    const key = `${section}:${item.sortOrder}`;
    if (seenModules.has(key)) continue;
    seenModules.add(key);
    moduleChoices.push({
      section,
      sectionTitle: SECTION_TITLES.en[section],
      sortOrder: item.sortOrder,
      name: item.name,
    });
    if (moduleOrders && !moduleOrders.has(item.sortOrder)) continue;
    moduleStats.set(key, {
      section,
      sectionTitle: SECTION_TITLES.en[section],
      name: item.name,
      sortOrder: item.sortOrder,
      eligible: 0,
      completed: 0,
      notCompleted: 0,
      scheduled: 0,
      overdue: 0,
      percent: 0,
      completedNames: [],
      openNames: [],
    });
  }
  for (const trainee of trainees) {
    const paths = activeTrainingPaths(trainee.path, trainee.secondPath);
    for (const row of trainee.modules) {
      if (row.module.archived || row.module.language !== trainee.language) continue;
      const section = asSection(row.module.section);
      if (!sectionOnPath(section, paths)) continue;
      if (moduleOrders && !moduleOrders.has(row.module.sortOrder)) continue;
      const stat = moduleStats.get(`${section}:${row.module.sortOrder}`);
      if (!stat) continue;
      const label = `${trainee.store.number} · ${trainee.name}`;
      stat.eligible += 1;
      if (row.completed) {
        stat.completed += 1;
        stat.completedNames.push(label);
      } else {
        stat.notCompleted += 1;
        stat.openNames.push(label);
        if (row.scheduledDate) stat.scheduled += 1;
        if (row.scheduledDate && row.scheduledDate < today) stat.overdue += 1;
      }
    }
  }
  const sectionOrder: SectionId[] = ["ORIENTATION", "FOUNDATION", "SERVICE", "PRODUCTION"];
  const moduleRows = [...moduleStats.values()]
    .map((row) => ({
      ...row,
      percent: row.eligible ? Math.round((row.completed / row.eligible) * 100) : 0,
      completedNames: row.completedNames.sort(),
      openNames: row.openNames.sort(),
    }))
    .filter((row) => !narrowing || moduleOrders || row.eligible > 0)
    .sort((a, b) => sectionOrder.indexOf(a.section) - sectionOrder.indexOf(b.section) || a.sortOrder - b.sortOrder);

  const scheduleRows = trainees.flatMap((trainee) => {
    const paths = activeTrainingPaths(trainee.path, trainee.secondPath);
    return trainee.modules
      .filter(
        (row) =>
          row.module.language === trainee.language &&
          onTrainingPaths(asSection(row.module.section), paths, row.module.archived),
      )
      .filter((row) => !moduleOrders || moduleOrders.has(row.module.sortOrder))
      .sort((a, b) => a.module.sortOrder - b.module.sortOrder)
      .map((row) => ({
        storeNumber: trainee.store.number,
        traineeName: trainee.name,
        sectionTitle: SECTION_TITLES[trainee.language === "es" ? "es" : "en"][asSection(row.module.section)],
        name: row.module.name,
        timeLabel: row.module.timeLabel,
        videos: row.module.videoCount === null ? "" : String(row.module.videoCount),
        credit: row.module.credit ?? "",
        date: row.scheduledDate ?? "",
        trainer: row.trainerLabel,
        completed: row.completed ? "Yes" : "No",
      }));
  });

  const detailLines: DetailLine[] = trainees.flatMap((trainee) => {
    const paths = activeTrainingPaths(trainee.path, trainee.secondPath);
    return trainee.modules
      .filter(
        (row) =>
          row.module.language === trainee.language &&
          onTrainingPaths(asSection(row.module.section), paths, row.module.archived),
      )
      .filter((row) => !moduleOrders || moduleOrders.has(row.module.sortOrder))
      .map((row) => {
        const marked = moduleMark(row.completed, row.completedDate, row.scheduledDate, today);
        return {
          personId: trainee.id,
          storeNumber: trainee.store.number,
          person: trainee.name,
          position: mapJobTitle(trainee.position),
          sectionTitle: SECTION_TITLES[trainee.language === "es" ? "es" : "en"][asSection(row.module.section)],
          moduleName: row.module.name,
          status: marked.status,
          date: marked.date,
          trainer: row.trainerLabel || "",
          sortOrder: row.module.sortOrder,
        };
      });
  });

  const peopleLines = bundles.map((row) => {
    const mark = personMarks(row);
    const foundationIn = Boolean(row.foundationDone) && row.foundationDone >= window.start && row.foundationDone <= window.end;
    const pathIn = Boolean(row.pathDone) && row.pathDone >= window.start && row.pathDone <= window.end;
    const serviceIn = Boolean(row.serviceDone) && row.serviceDone >= window.start && row.serviceDone <= window.end;
    const productionIn = Boolean(row.productionDone) && row.productionDone >= window.start && row.productionDone <= window.end;
    return {
      id: row.id,
      storeNumber: row.storeNumber,
      person: row.name,
      position: row.position,
      statuses: mark.statuses,
      date: mark.date,
      foundationDone: row.foundationDone ? listDate(row.foundationDone) : "Not completed",
      foundationCompleted: row.foundationDone ? listDate(row.foundationDone) : "—",
      serviceCompleted: completedDateCell(row.serviceDone, row.onService),
      productionCompleted: completedDateCell(row.productionDone, row.onProduction),
      pathDone: row.pathDone ? listDate(row.pathDone) : row.paths.length ? "In progress" : "Needs a path",
      daysToFoundation: row.foundationDone ? daysBetween(row.startDate, row.foundationDone) : null,
      daysToPath: row.pathDone ? daysBetween(row.startDate, row.pathDone) : null,
      foundationPercent: row.foundationPercent,
      inTimeWindow: rangeIsAll || foundationIn || pathIn || serviceIn || productionIn,
      overdue: row.overdue.filter((session) => rangeIsAll || (session.date >= window.start && session.date <= window.end)),
      completed: row.completedInRange,
    };
  });

  const needingPath: PathNeedRow[] = bundles
    .filter((row) => row.paths.length === 0)
    .map((row) => ({
      storeNumber: row.storeNumber,
      traineeName: row.name,
      startDate: row.startDate,
      foundationPercent: row.foundationPercent,
    }));

  return {
    today,
    locked: !canSeeManyStores(who),
    entireOrg: canSeeManyStores(who) && selected.length === known.length,
    orgWide: isFullAdmin(who),
    stores: known,
    selected,
    range: window.range,
    start: window.start,
    end: window.end,
    query: personText,
    personIds: personIds ? [...personIds] : null,
    singlePerson: personIds?.size === 1,
    statuses: statusFilter,
    statusLabel: !statusFilter ? "All Statuses" : statusFilter.length === 0 ? "No Statuses" : statusFilter.join(", "),
    personLabel: !personIds
      ? personText || "All People"
      : personIds.size === 0
        ? "No People"
        : fetched
            .filter((trainee) => personIds.has(trainee.id))
            .map((trainee) => trainee.name)
            .join(", ") || "No People",
    peopleChoices: fetched.map((trainee) => ({
      id: trainee.id,
      name: trainee.name,
      storeNumber: trainee.store.number,
    })),
    path: pathFilter,
    position: positionFilter,
    moduleSortOrders: moduleOrders ? [...moduleOrders] : null,
    moduleLabel: !moduleOrders
      ? "All Modules"
      : moduleOrders.size === 0
        ? "No Modules"
        : moduleChoices
            .filter((row) => moduleOrders.has(row.sortOrder))
            .map((row) => row.name)
            .join(", ") || "Selected Modules",
    pathLabel: pathFilter === "none" ? "Needs a Path" : pathFilter === "SERVICE" ? "Service" : pathFilter === "PRODUCTION" ? "Production" : "All Paths",
    positionChoices: [...new Set(fetched.map((trainee) => mapJobTitle(trainee.position)).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    moduleChoices,
    completion,
    completionTotal,
    overdueByStore,
    overdueByTrainer,
    overdueTotal: overdueByStore.reduce((sum, row) => sum + row.count, 0),
    trainerActivity,
    trainerActivityTotal: trainerActivity.reduce((sum, row) => sum + row.count, 0),
    timeRows,
    needingPath,
    moduleRows,
    scheduleRows,
    detailLines,
    peopleLines,
  };
}

export type ReportData = Awaited<ReturnType<typeof getReports>>;

function statusOk(selected: string[] | null, values: string[]) {
  if (!selected) return true;
  if (selected.length === 0) return false;
  return values.some((value) => selected.includes(value));
}

export function statusOptions(kind: ReportKind, singlePerson: boolean): string[] {
  if (kind === "development") return ["Has Work", "No Work"];
  if (kind === "trainers") return ["Completed"];
  if (kind === "overdue") return ["Overdue"];
  if (kind === "modules" || kind === "schedule" || singlePerson) return ["Completed", "Not Completed", "Scheduled", "Overdue"];
  return ["Completed", "In Progress", "Overdue", "Paused", "Needs a Path"];
}

function peopleRows(data: ReportData, predicate: (row: ReportData["peopleLines"][number]) => boolean) {
  return data.peopleLines.filter((row) => predicate(row) && statusOk(data.statuses, row.statuses));
}

function moduleRowsFor(data: ReportData, personId?: string) {
  return data.detailLines.filter((row) => (personId ? row.personId === personId : true) && statusOk(data.statuses, [row.status]));
}

function personGroup(row: { storeNumber: string; position: string; person: string }): PdfRowGroup {
  return { restaurant: row.storeNumber, position: row.position, person: row.person };
}

function groupedCsv(filename: string, header: string[], lines: { cells: string[]; group: PdfRowGroup }[]) {
  return {
    filename,
    csv: toCsv([header, ...lines.map((line) => line.cells)]),
    groups: lines.map((line) => line.group),
  };
}

export function reportCsv(kind: ReportKind, data: ReportData): { filename: string; csv: string; groups: PdfRowGroup[] } {
  const onePerson = data.singlePerson ? data.peopleLines.find((row) => data.personIds?.includes(row.id)) : undefined;
  if (kind === "completion") {
    if (onePerson) {
      return groupedCsv(
        "completion.csv",
        ["Section", "Module", "Status", "Date"],
        moduleRowsFor(data, onePerson.id).map((row) => ({
          cells: [row.sectionTitle, row.moduleName, row.status, row.date],
          group: personGroup(onePerson),
        })),
      );
    }
    return groupedCsv(
      "completion.csv",
      ["Restaurant", "Person", "Status", "Date"],
      peopleRows(data, () => true).map((row) => ({
        cells: [row.storeNumber, row.person, row.statuses.join(", "), row.date],
        group: personGroup(row),
      })),
    );
  }
  if (kind === "overdue") {
    if (onePerson) {
      return groupedCsv(
        "overdue-sessions.csv",
        ["Section", "Module", "Status", "Scheduled Date", "Trainer"],
        onePerson.overdue
          .filter(() => statusOk(data.statuses, ["Overdue"]))
          .map((row) => ({
            cells: [row.sectionTitle, row.moduleName, "Overdue", listDate(row.date), row.trainerName],
            group: personGroup(onePerson),
          })),
      );
    }
    const lines: { cells: string[]; group: PdfRowGroup }[] = [];
    for (const person of peopleRows(data, (row) => row.overdue.length > 0)) {
      for (const session of person.overdue) {
        if (!statusOk(data.statuses, ["Overdue"])) continue;
        lines.push({
          cells: [person.storeNumber, person.person, session.moduleName, "Overdue", listDate(session.date), session.trainerName],
          group: personGroup(person),
        });
      }
    }
    return groupedCsv("overdue-sessions.csv", ["Restaurant", "Person", "Module", "Status", "Scheduled Date", "Trainer"], lines);
  }
  if (kind === "trainers") {
    if (onePerson) {
      return groupedCsv(
        "trainer-activity.csv",
        ["Section", "Module", "Trainer", "Status", "Date Completed"],
        onePerson.completed
          .filter(() => statusOk(data.statuses, ["Completed"]))
          .map((row) => ({
            cells: [row.sectionTitle, row.moduleName, row.trainerName, "Completed", listDate(row.date)],
            group: personGroup(onePerson),
          })),
      );
    }
    const lines: { cells: string[]; group: PdfRowGroup }[] = [];
    for (const person of data.peopleLines) {
      if (!statusOk(data.statuses, ["Completed"])) continue;
      for (const session of person.completed) {
        lines.push({
          cells: [person.storeNumber, session.trainerName, person.person, session.moduleName, "Completed", listDate(session.date)],
          group: personGroup(person),
        });
      }
    }
    return groupedCsv("trainer-activity.csv", ["Restaurant", "Trainer", "Person", "Module", "Status", "Date Completed"], lines);
  }
  if (kind === "time") {
    if (onePerson) {
      return groupedCsv(
        "time-to-complete.csv",
        ["Section", "Module", "Status", "Date", "Foundation Completed", "Service Completed", "Production Completed"],
        moduleRowsFor(data, onePerson.id).map((row) => ({
          cells: [row.sectionTitle, row.moduleName, row.status, row.date, onePerson.foundationCompleted, onePerson.serviceCompleted, onePerson.productionCompleted],
          group: personGroup(onePerson),
        })),
      );
    }
    return groupedCsv(
      "time-to-complete.csv",
      ["Restaurant", "Person", "Status", "Foundation Completed", "Path Completed", "Service Completed", "Production Completed"],
      peopleRows(data, (row) => row.inTimeWindow).map((row) => ({
        cells: [row.storeNumber, row.person, row.statuses.join(", "), row.foundationCompleted, row.pathDone, row.serviceCompleted, row.productionCompleted],
        group: personGroup(row),
      })),
    );
  }
  if (kind === "modules" || kind === "schedule") {
    const lines = moduleRowsFor(data, onePerson?.id).sort(
      (a, b) => a.storeNumber.localeCompare(b.storeNumber) || a.person.localeCompare(b.person) || a.sortOrder - b.sortOrder,
    );
    if (onePerson) {
      const header = kind === "schedule" ? ["Section", "Module", "Status", "Date", "Trainer"] : ["Section", "Module", "Status", "Date"];
      return groupedCsv(
        kind === "schedule" ? "individual-training-schedule.csv" : "completion-by-module.csv",
        header,
        lines.map((row) => ({
          cells: kind === "schedule" ? [row.sectionTitle, row.moduleName, row.status, row.date, row.trainer] : [row.sectionTitle, row.moduleName, row.status, row.date],
          group: personGroup(onePerson),
        })),
      );
    }
    const header =
      kind === "schedule"
        ? ["Restaurant", "Person", "Section", "Module", "Status", "Date", "Trainer"]
        : ["Restaurant", "Person", "Section", "Module", "Status", "Date"];
    return groupedCsv(
      kind === "schedule" ? "individual-training-schedule.csv" : "completion-by-module.csv",
      header,
      lines.map((row) => ({
        cells:
          kind === "schedule"
            ? [row.storeNumber, row.person, row.sectionTitle, row.moduleName, row.status, row.date, row.trainer]
            : [row.storeNumber, row.person, row.sectionTitle, row.moduleName, row.status, row.date],
        group: personGroup(row),
      })),
    );
  }
  if (onePerson) {
    return groupedCsv(
      "trainees-needing-a-path.csv",
      ["Section", "Module", "Status", "Date"],
      moduleRowsFor(data, onePerson.id).map((row) => ({
        cells: [row.sectionTitle, row.moduleName, row.status, row.date],
        group: personGroup(onePerson),
      })),
    );
  }
  return groupedCsv(
    "trainees-needing-a-path.csv",
    ["Restaurant", "Person", "Status", "Foundation", "Date"],
    peopleRows(data, (row) => row.statuses.includes("Needs a Path")).map((row) => ({
      cells: [row.storeNumber, row.person, "Needs a Path", `${row.foundationPercent}%`, row.date],
      group: personGroup(row),
    })),
  );
}

const REPORT_TITLES: Record<ReportKind, string> = {
  completion: "Completion",
  overdue: "Overdue",
  trainers: "Trainers",
  time: "Time to Complete",
  modules: "By Module",
  path: "Needs a Path",
  schedule: "Individual Training Schedule",
  development: "Development",
};

export function reportHeading(kind: ReportKind, data: ReportData, typeLabel = "Crew Training") {
  const usesDates = kind === "overdue" || kind === "trainers" || kind === "time";
  const dateLine = !usesDates
    ? "Dates: Current Snapshot"
    : data.range === "all"
      ? "Dates: All Dates"
      : `Dates: ${data.start} to ${data.end}`;
  const filters = [`Type: ${typeLabel}`, `Person: ${data.personLabel}`, `Position: ${data.position || "All Positions"}`];
  if (kind !== "path") filters.splice(1, 0, `Path: ${data.pathLabel}`);
  if (kind !== "development") filters.push(`Modules: ${data.moduleLabel}`);
  filters.push(`Status: ${data.statusLabel}`);
  filters.push(dateLine);
  return {
    title: REPORT_TITLES[kind],
    restaurants: data.locked || !data.entireOrg ? data.selected.join(", ") || "None" : "All Restaurants",
    filters,
  };
}

export function reportPdf(kind: ReportKind, data: ReportData, typeLabel = "Crew Training") {
  const table = reportCsv(kind, data);
  const parsed = parseCsv(table.csv);
  const headers = parsed[0] ?? [];
  const rows = parsed.slice(1);
  const heading = reportHeading(kind, data, typeLabel);
  const bytes = renderReportPdf({
    title: heading.title,
    restaurants: heading.restaurants,
    filters: heading.filters,
    headers,
    rows,
    sections: reportPdfSections(headers, rows, { splitPeople: (data.personIds?.length ?? 0) >= 2 }),
  });
  return { filename: table.filename.replace(/\.csv$/, ".pdf"), bytes };
}
