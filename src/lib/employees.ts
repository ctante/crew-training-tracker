import { access, canViewEmployeeRoster, isFullAdmin, requireEmployeeRosterWriter, storeIdWhere, type Access } from "./access";
import { prisma } from "./db";
import { SESSION_COOKIE, verifySessionToken } from "./session";
import { MAPPED_POSITIONS, rosterTrainerPosition } from "./constants";
import { parseCsv } from "./csv";
import { normalizeStoreNumber } from "./format";

export function employeeNameKey(name: string) {
  return name.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ");
}

const NAME_PARTICLES = new Set(["de", "del", "la", "y"]);

function formatNameWord(word: string, isFirst: boolean): string {
  if (!word) return word;
  if (word.includes("-")) {
    return word
      .split("-")
      .map((part, index) => formatNameWord(part, isFirst && index === 0))
      .join("-");
  }
  const lower = word.toLowerCase().replace(/[’‘]/g, "'");
  if (/^(i{1,3}|iv|v|vi{0,3}|ix|x)$/.test(lower)) return lower.toUpperCase();
  if (lower === "jr" || lower === "jr.") return lower.endsWith(".") ? "Jr." : "Jr";
  if (lower === "sr" || lower === "sr.") return lower.endsWith(".") ? "Sr." : "Sr";
  if (!isFirst && NAME_PARTICLES.has(lower)) return lower;
  if (lower.startsWith("mc") && lower.length > 3) return "Mc" + lower.charAt(2).toUpperCase() + lower.slice(3);
  if (lower.startsWith("mac") && lower.length > 4 && lower !== "macias") {
    return "Mac" + lower.charAt(3).toUpperCase() + lower.slice(4);
  }
  if (lower.includes("'")) {
    return lower
      .split("'")
      .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : part))
      .join("'");
  }
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function titleCasePersonName(raw: string) {
  const cleaned = raw.trim().replace(/[’‘]/g, "'").replace(/\s+/g, " ");
  if (!cleaned) return "";
  return cleaned
    .split(" ")
    .map((word, index) => formatNameWord(word, index === 0))
    .join(" ")
    .slice(0, 80);
}

export function chooseDisplayName(rosterName: string, existing?: string) {
  const titled = titleCasePersonName(rosterName);
  const current = existing?.trim().replace(/\s+/g, " ") ?? "";
  const roster = rosterName.trim().replace(/\s+/g, " ");
  if (current && employeeNameKey(current) === employeeNameKey(roster) && current !== roster) return current.slice(0, 80);
  return titled;
}

const CREW_TITLES = new Set(["PRIMARY MAIN PERSON", "BACKUP MAINTENANCE PERSON"]);

export function mapJobTitle(raw: string) {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return "";
  const key = cleaned.toUpperCase().replace(/\./g, "").replace(/\s+/g, " ").trim();
  if (CREW_TITLES.has(key)) return "Crew Person";
  return cleaned
    .toLowerCase()
    .replace(/(^|[^a-z])([a-z])/g, (_, lead: string, letter: string) => lead + letter.toUpperCase())
    .replace(/\b(i{1,3}|iv|vi{0,3}|ix|x)\b/gi, (token) => token.toUpperCase());
}

const POSITION_HEADERS = [
  "position",
  "job title",
  "primary job title code description",
  "job title code description",
  "primary job title",
];
const STORE_HEADERS = ["store", "store #", "store number", "location", "restaurant", "restaurant #", "restaurant number"];
const NAME_HEADERS = ["name", "employee", "employee name"];
const FIRST_HEADERS = ["first name", "first"];
const LAST_HEADERS = ["last name", "last"];

function headerKey(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function columnIndex(headers: string[], names: string[]) {
  return names.map((name) => headers.indexOf(headerKey(name))).find((item) => item >= 0) ?? -1;
}

export function readRosterTable(table: string[][]) {
  if (table.length < 2) throw new Error("The roster file needs a header and at least one person.");
  const headers = table[0].map(headerKey);
  const storeCol = columnIndex(headers, STORE_HEADERS);
  const nameCol = columnIndex(headers, NAME_HEADERS);
  const firstCol = columnIndex(headers, FIRST_HEADERS);
  const lastCol = columnIndex(headers, LAST_HEADERS);
  const jobCol = columnIndex(headers, POSITION_HEADERS);
  if (storeCol < 0) throw new Error("The header needs a store column: Store, Store #, Location, or Restaurant. Nothing was changed.");
  if (nameCol < 0 && (firstCol < 0 || lastCol < 0)) {
    throw new Error("The header needs a name column: Name, Employee Name, or First Name and Last Name. Nothing was changed.");
  }
  if (jobCol < 0) {
    throw new Error(
      "The header needs a position column: Position, Job Title, or Primary Job Title Code Description. Nothing was changed.",
    );
  }
  const idCol = columnIndex(headers, ["employee_id", "employee id", "external id"]);
  const activeCol = columnIndex(headers, ["active"]);
  const people: {
    store: string;
    name: string;
    position: string;
    employeeId: string;
    active: boolean;
    row: number;
  }[] = [];
  const skipped: { store: string; row: number }[] = [];
  table.slice(1).forEach((row, index) => {
    const store = (row[storeCol] ?? "").trim();
    const combined = nameCol >= 0 ? (row[nameCol] ?? "").trim() : `${row[firstCol] ?? ""} ${row[lastCol] ?? ""}`.trim();
    const name = combined.replace(/\s+/g, " ");
    if (!store) return;
    const fileRow = index + 2;
    if (isPlaceholderName(name)) {
      skipped.push({ store: normalizeStoreNumber(store), row: fileRow });
      return;
    }
    people.push({
      store,
      name,
      position: mapJobTitle(row[jobCol] ?? ""),
      employeeId: idCol >= 0 ? (row[idCol] ?? "").trim() : "",
      active: activeCol >= 0 ? activeFlag(row[activeCol]) : true,
      row: fileRow,
    });
  });
  return { people, skipped };
}

export function parseRosterCsv(text: string): SnapshotPerson[] {
  return readRosterTable(parseCsv(text)).people.map((row) => ({
    store: row.store,
    name: row.name,
    employeeId: row.employeeId || undefined,
    position: row.position,
    row: row.row,
  }));
}

export type NameShape = { loose: string; tokens: string[]; significant: string[] };

export function nameShape(name: string): NameShape {
  const loose = name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z'\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const tokens = loose.split(" ").filter(Boolean);
  return { loose, tokens, significant: tokens.filter((token) => token.length > 1) };
}

const PLACEHOLDER_WORDS = new Set(["undefined", "null", "nan", "none"]);

export function isPlaceholderName(name: string) {
  const cleaned = name.trim().replace(/\s+/g, " ");
  if (cleaned.length < 2) return true;
  return cleaned
    .toLowerCase()
    .split(/\s+/)
    .some((word) => PLACEHOLDER_WORDS.has(word.replace(/[^a-z]/g, "")));
}

export function fuzzyNameKey(name: string) {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[-–—]/g, " ")
    .replace(/[^a-z\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function editDistance(left: string, right: string) {
  if (left === right) return 0;
  const gap = Math.abs(left.length - right.length);
  if (gap > 2) return gap;
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost);
    }
    previous = current;
  }
  return previous[right.length];
}

export function rosterNamesLikelySame(leftName: string, rightName: string) {
  const left = fuzzyNameKey(leftName);
  const right = fuzzyNameKey(rightName);
  if (!left || !right) return false;
  if (left === right) return true;
  const limit = left.length < 8 || right.length < 8 ? 1 : 2;
  if (editDistance(left, right) <= limit) return true;
  const leftTokens = left.split(" ").filter(Boolean);
  const rightTokens = right.split(" ").filter(Boolean);
  if (!leftTokens.length || !rightTokens.length) return false;
  const sameEnds = leftTokens[0] === rightTokens[0] && leftTokens.at(-1) === rightTokens.at(-1);
  if (sameEnds && leftTokens.length >= 2 && rightTokens.length >= 2) {
    const shorter = leftTokens.length <= rightTokens.length ? leftTokens : rightTokens;
    const longer = shorter === leftTokens ? rightTokens : leftTokens;
    if (shorter.every((token) => longer.includes(token))) return true;
  }
  return leftTokens.at(-1) === rightTokens.at(-1) && editDistance(leftTokens[0], rightTokens[0]) <= 1;
}

export function namesMatch(leftName: string, rightName: string) {
  const left = nameShape(leftName);
  const right = nameShape(rightName);
  if (!left.loose || !right.loose) return false;
  if (left.loose === right.loose) return true;
  const shorter = left.significant.length <= right.significant.length ? left.significant : right.significant;
  const longer = shorter === left.significant ? right.significant : left.significant;
  if (shorter.length >= 2 && shorter.every((token) => longer.includes(token))) return true;
  const leftLast = left.significant.at(-1) ?? "";
  const rightLast = right.significant.at(-1) ?? "";
  if (leftLast && leftLast === rightLast) {
    const leftFirst = left.significant[0] ?? "";
    const rightFirst = right.significant[0] ?? "";
    const min = Math.min(leftFirst.length, rightFirst.length);
    if (min >= 3 && (leftFirst.startsWith(rightFirst) || rightFirst.startsWith(leftFirst))) return true;
    if (left.tokens[0]?.length === 1 && rightFirst.startsWith(left.tokens[0])) return true;
    if (right.tokens[0]?.length === 1 && leftFirst.startsWith(right.tokens[0])) return true;
  }
  if (left.significant.length === 1 && right.significant.length >= 1) {
    const short = left.significant[0];
    return short.length >= 3 && right.significant[0].startsWith(short);
  }
  if (right.significant.length === 1 && left.significant.length >= 1) {
    const short = right.significant[0];
    return short.length >= 3 && left.significant[0].startsWith(short);
  }
  return false;
}

export function uniqueNameMatches<T extends { name: string }, U extends { name: string }>(left: T[], right: U[]) {
  const hits = left.map((item) => ({ item, matches: right.filter((other) => namesMatch(item.name, other.name)) }));
  const rightCount = new Map<U, number>();
  for (const row of hits) {
    for (const match of row.matches) rightCount.set(match, (rightCount.get(match) ?? 0) + 1);
  }
  const pairs: { left: T; right: U }[] = [];
  const ambiguous: { name: string; candidates: string[] }[] = [];
  for (const row of hits) {
    if (row.matches.length === 1 && rightCount.get(row.matches[0]) === 1) {
      pairs.push({ left: row.item, right: row.matches[0] });
    } else if (row.matches.length > 0) {
      ambiguous.push({ name: row.item.name, candidates: [...new Set(row.matches.map((match) => match.name))] });
    }
  }
  return { pairs, ambiguous };
}

export function rosterCsvBody(text: string, contentType: string) {
  const type = contentType.toLowerCase();
  if (type.includes("csv")) return true;
  const trimmed = text.replace(/^\uFEFF/, "").trimStart();
  if (trimmed.startsWith("[") || trimmed.startsWith("{")) return false;
  const first = headerKey(trimmed.split(/\r?\n/, 1)[0] ?? "");
  return (
    STORE_HEADERS.some((name) => first.includes(name)) ||
    FIRST_HEADERS.some((name) => first.includes(name)) ||
    POSITION_HEADERS.some((name) => first.includes(name))
  );
}

export function visibleLinkedWhere(_showInactive?: boolean) {
  return { OR: [{ employeeId: null }, { employee: { is: { active: true } } }] };
}

export function onActiveRoster(person: { employeeId?: string | null; employee?: { active: boolean } | null }) {
  if (!person.employeeId) return true;
  return person.employee?.active === true;
}

export async function showInactiveEmployees(requested: boolean) {
  if (!requested) return false;
  const who = await access();
  return isFullAdmin(who);
}

type SnapshotPerson = { store: string; employeeId?: string; name: string; position?: string; row?: number };

function recentEnough(person: { active: boolean; lastSyncedAt: Date | null; updatedAt: Date }, now: Date) {
  if (person.active) return true;
  const stamp = person.lastSyncedAt ?? person.updatedAt;
  return now.getTime() - stamp.getTime() <= 30 * 24 * 60 * 60 * 1000;
}

export async function syncEmployeeSnapshot(rows: SnapshotPerson[], extraSkipped: { store: string; row: number }[] = []) {
  const skipped: { store: string; row: number }[] = extraSkipped.map((row) => ({
    store: normalizeStoreNumber(row.store),
    row: row.row,
  }));
  const usable: SnapshotPerson[] = [];
  rows.forEach((row, index) => {
    const name = row.name.trim().replace(/\s+/g, " ");
    const store = normalizeStoreNumber(row.store);
    const fileRow = row.row ?? index + 1;
    if (isPlaceholderName(name)) skipped.push({ store, row: fileRow });
    else usable.push({ ...row, name, store });
  });
  const total = usable.length + skipped.length;
  if (usable.length === 0 || (total > 0 && skipped.length / total > 0.02)) {
    return {
      rejected: true as const,
      error: usable.length === 0 ? "The roster file has no usable names. Nothing was changed." : "Too many placeholder names. Nothing was changed.",
      skipped,
      possibleDuplicates: [] as { store: string; name: string; candidates: string[] }[],
      added: 0,
      updated: 0,
      deactivated: 0,
      reactivated: 0,
      corrected: 0,
      corrections: [] as { store: string; kind: string; fromName: string; toName: string; position: string; note: string }[],
      ambiguous: [] as { store: string; kind: string; name: string; candidates: string[] }[],
      blankBefore: 0,
      blankAfter: 0,
      byStore: [] as { store: string; active: number; inactive: number }[],
      hidden: [] as { kind: string; store: string; name: string }[],
    };
  }
  const skipDeactivate = new Set(skipped.map((row) => row.store));
  const stores = await prisma.store.findMany();
  const byNumber = new Map(stores.map((store) => [store.number, store]));
  const now = new Date();
  const blankBefore = await prisma.employee.count({ where: { position: "" } });
  let added = 0;
  let updated = 0;
  let deactivated = 0;
  let reactivated = 0;
  let corrected = 0;
  const corrections: { store: string; kind: string; fromName: string; toName: string; position: string; note: string }[] = [];
  const ambiguous: { store: string; kind: string; name: string; candidates: string[] }[] = [];
  const possibleDuplicates: { store: string; name: string; candidates: string[] }[] = [];
  const pending: { storeId: string; storeNumber: string; name: string; position: string; externalId: string | null }[] = [];
  const seenByStore = new Map<string, Set<string>>();
  const cache = new Map<string, Awaited<ReturnType<typeof prisma.employee.findMany>>>();

  for (const row of usable) {
    const number = normalizeStoreNumber(row.store);
    const store = byNumber.get(number);
    const name = row.name.trim().replace(/\s+/g, " ");
    if (!store || name.length < 2) continue;
    const externalId = row.employeeId?.trim() || null;
    const incomingPosition = mapJobTitle(row.position ?? "").slice(0, 80);
    const storedName = (current?: string) => chooseDisplayName(name, current);
    const people = cache.get(store.id) ?? (await prisma.employee.findMany({ where: { storeId: store.id } }));
    cache.set(store.id, people);
    const match = externalId
      ? people.find((person) => person.externalId === externalId) ??
        people.find((person) => !person.externalId && employeeNameKey(person.name) === employeeNameKey(name))
      : people.find((person) => employeeNameKey(person.name) === employeeNameKey(name));
    if (match) {
      await prisma.employee.update({
        where: { id: match.id },
        data: {
          name: storedName(match.name),
          position: incomingPosition || match.position,
          active: true,
          externalId: externalId ?? match.externalId,
          source: "qsrsoft",
          lastSyncedAt: now,
        },
      });
      const nextName = storedName(match.name);
      const renamed = employeeNameKey(match.name) !== employeeNameKey(name);
      if (renamed) {
        corrected += 1;
        corrections.push({ store: store.number, kind: "employee", fromName: match.name, toName: nextName, position: incomingPosition || match.position, note: "" });
      } else if (match.active) updated += 1;
      else reactivated += 1;
      const seen = seenByStore.get(store.id) ?? new Set<string>();
      seen.add(match.id);
      seenByStore.set(store.id, seen);
      Object.assign(match, {
        name: storedName(match.name),
        position: incomingPosition || match.position,
        externalId: externalId ?? match.externalId,
        active: true,
        source: "qsrsoft",
      });
    } else {
      pending.push({ storeId: store.id, storeNumber: store.number, name: name.slice(0, 80), position: incomingPosition, externalId });
    }
  }

  const pendingByStore = new Map<string, typeof pending>();
  for (const row of pending) {
    pendingByStore.set(row.storeId, [...(pendingByStore.get(row.storeId) ?? []), row]);
  }
  for (const [storeId, rowsForStore] of pendingByStore) {
    const people = cache.get(storeId) ?? [];
    const seen = seenByStore.get(storeId) ?? new Set<string>();
    const candidates = people.filter((person) => !seen.has(person.id) && recentEnough(person, now));
    const hits = rowsForStore.map((row) => ({
      row,
      matches: candidates.filter((person) => rosterNamesLikelySame(row.name, person.name)),
    }));
    const candidateUse = new Map<string, number>();
    for (const hit of hits) {
      for (const match of hit.matches) candidateUse.set(match.id, (candidateUse.get(match.id) ?? 0) + 1);
    }
    const usedRows = new Set<(typeof rowsForStore)[number]>();
    for (const hit of hits) {
      const unique = hit.matches.length === 1 && candidateUse.get(hit.matches[0].id) === 1 ? hit.matches[0] : null;
      if (!unique) {
        if (hit.matches.length > 0) {
          const names = [...new Set(hit.matches.map((match) => match.name))];
          possibleDuplicates.push({ store: hit.row.storeNumber, name: hit.row.name, candidates: names });
          ambiguous.push({ store: hit.row.storeNumber, kind: "employee", name: hit.row.name, candidates: names });
        }
        continue;
      }
      const nextName = titleCasePersonName(hit.row.name);
      const position = hit.row.position || unique.position;
      await prisma.employee.update({
        where: { id: unique.id },
        data: {
          name: nextName,
          position,
          active: true,
          externalId: hit.row.externalId ?? unique.externalId,
          source: "qsrsoft",
          lastSyncedAt: now,
        },
      });
      corrected += 1;
      corrections.push({
        store: hit.row.storeNumber,
        kind: "employee",
        fromName: unique.name,
        toName: nextName,
        position,
        note: "",
      });
      seen.add(unique.id);
      usedRows.add(hit.row);
      Object.assign(unique, { name: nextName, position, active: true, source: "qsrsoft", externalId: hit.row.externalId ?? unique.externalId });
    }
    const creating = rowsForStore.filter((row) => !usedRows.has(row));
    if (creating.length) {
      await prisma.employee.createMany({
        data: creating.map((row) => ({
          storeId,
          name: titleCasePersonName(row.name),
          position: row.position,
          active: true,
          externalId: row.externalId,
          source: "qsrsoft" as const,
          lastSyncedAt: now,
        })),
      });
      added += creating.length;
    }
    const refreshed = await prisma.employee.findMany({ where: { storeId } });
    const createdKeys = new Set(creating.map((row) => employeeNameKey(row.name)));
    for (const person of refreshed) {
      if (createdKeys.has(employeeNameKey(person.name))) seen.add(person.id);
    }
    seenByStore.set(storeId, seen);
    cache.set(storeId, refreshed);
  }

  for (const [storeId, seen] of seenByStore) {
    const storeNumber = stores.find((store) => store.id === storeId)?.number;
    if (storeNumber && skipDeactivate.has(storeNumber)) continue;
    const retired = await prisma.employee.updateMany({
      where: { storeId, active: true, id: { notIn: [...seen] } },
      data: { active: false, lastSyncedAt: now },
    });
    deactivated += retired.count;
  }
  const linked = await correctRosterNames([...seenByStore.keys()]);
  corrected += linked.corrected;
  corrections.push(...linked.corrections);
  ambiguous.push(...linked.ambiguous);
  await linkEmployees();
  await refreshRosterPositions();
  if (corrections.length || ambiguous.length) {
    await prisma.rosterCorrection.createMany({
      data: [
        ...corrections.map((row) => ({
          storeNumber: row.store,
          kind: row.kind,
          fromName: row.fromName,
          toName: row.toName,
          position: row.position,
          note: "corrected",
        })),
        ...ambiguous.map((row) => ({
          storeNumber: row.store,
          kind: row.kind,
          fromName: row.name,
          toName: "",
          position: "",
          note: `ambiguous: ${row.candidates.join(", ")}`,
        })),
      ],
    });
  }
  const report = await rosterReport();
  const blankAfter = await prisma.employee.count({ where: { position: "" } });
  return { rejected: false as const, skipped, possibleDuplicates, added, updated, deactivated, reactivated, corrected, corrections, ambiguous, blankBefore, blankAfter, ...report };
}

async function rosterReport() {
  const [employees, trainees, trainers] = await Promise.all([
    prisma.employee.findMany({ include: { store: true } }),
    prisma.trainee.findMany({
      where: { employee: { is: { active: false } } },
      include: { store: true },
      orderBy: [{ store: { number: "asc" } }, { name: "asc" }],
    }),
    prisma.staff.findMany({
      where: { employee: { is: { active: false } } },
      include: { store: true },
      orderBy: [{ store: { number: "asc" } }, { name: "asc" }],
    }),
  ]);
  const byStore = new Map<string, { active: number; inactive: number }>();
  for (const person of employees) {
    const counts = byStore.get(person.store.number) ?? { active: 0, inactive: 0 };
    if (person.active) counts.active += 1;
    else counts.inactive += 1;
    byStore.set(person.store.number, counts);
  }
  return {
    byStore: [...byStore.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([store, counts]) => ({ store, ...counts })),
    hidden: [
      ...trainees.map((person) => ({ kind: "trainee", store: person.store.number, name: person.name })),
      ...trainers.map((person) => ({ kind: "trainer", store: person.store.number, name: person.name })),
    ],
  };
}

async function correctRosterNames(storeIds: string[]) {
  let corrected = 0;
  const corrections: { store: string; kind: string; fromName: string; toName: string; position: string; note: string }[] = [];
  const ambiguous: { store: string; kind: string; name: string; candidates: string[] }[] = [];
  if (!storeIds.length) return { corrected, corrections, ambiguous };
  const stores = await prisma.store.findMany({
    where: { id: { in: storeIds } },
    include: {
      employees: { where: { active: true } },
      trainees: { where: { employeeId: null } },
      staff: { where: { OR: [{ employeeId: null }, { rosterSource: "manual" }] } },
    },
  });
  for (const store of stores) {
    const traineePairs = uniqueNameMatches(store.trainees, store.employees);
    for (const pair of traineePairs.pairs) {
      await prisma.trainee.update({
        where: { id: pair.left.id },
        data: { employeeId: pair.right.id, name: pair.right.name, position: pair.right.position },
      });
      corrected += 1;
      corrections.push({ store: store.number, kind: "trainee", fromName: pair.left.name, toName: pair.right.name, position: pair.right.position, note: "" });
    }
    for (const skip of traineePairs.ambiguous) {
      ambiguous.push({ store: store.number, kind: "trainee", name: skip.name, candidates: skip.candidates });
    }
    const staffPairs = uniqueNameMatches(store.staff, store.employees);
    for (const pair of staffPairs.pairs) {
      const same = pair.left.employeeId === pair.right.id && pair.left.name === pair.right.name;
      if (same) continue;
      await prisma.staff.update({
        where: { id: pair.left.id },
        data: { employeeId: pair.right.id, name: pair.right.name },
      });
      corrected += 1;
      corrections.push({ store: store.number, kind: "trainer", fromName: pair.left.name, toName: pair.right.name, position: pair.right.position, note: "" });
    }
    for (const skip of staffPairs.ambiguous) {
      ambiguous.push({ store: store.number, kind: "trainer", name: skip.name, candidates: skip.candidates });
    }
  }
  return { corrected, corrections, ambiguous };
}

export async function rosterPositionForName(storeId: string, name: string) {
  const people = await prisma.employee.findMany({ where: { storeId } });
  const matches = people.filter((person) => employeeNameKey(person.name) === employeeNameKey(name));
  if (matches.length !== 1) return null;
  return {
    employeeId: matches[0].id,
    position: mapJobTitle(matches[0].position).slice(0, 80),
  };
}

export async function linkEmployees() {
  const stores = await prisma.store.findMany({
    include: { employees: true, trainees: true, staff: true },
  });
  let traineesLinked = 0;
  let trainersLinked = 0;
  let traineesAmbiguous = 0;
  let trainersAmbiguous = 0;
  for (const store of stores) {
    const groups = new Map<string, typeof store.employees>();
    for (const person of store.employees) {
      const key = employeeNameKey(person.name);
      if (!key) continue;
      groups.set(key, [...(groups.get(key) ?? []), person]);
    }
    for (const trainee of store.trainees) {
      const matches = groups.get(employeeNameKey(trainee.name)) ?? [];
      if (matches.length !== 1) {
        if (matches.length > 1) traineesAmbiguous += 1;
        continue;
      }
      if (trainee.employeeId === matches[0].id) continue;
      await prisma.trainee.update({ where: { id: trainee.id }, data: { employeeId: matches[0].id } });
      traineesLinked += 1;
    }
    for (const trainer of store.staff) {
      const matches = groups.get(employeeNameKey(trainer.name)) ?? [];
      if (matches.length !== 1) {
        if (matches.length > 1) trainersAmbiguous += 1;
        continue;
      }
      if (trainer.employeeId === matches[0].id) continue;
      await prisma.staff.update({ where: { id: trainer.id }, data: { employeeId: matches[0].id } });
      trainersLinked += 1;
    }
  }
  return { traineesLinked, trainersLinked, traineesAmbiguous, trainersAmbiguous };
}

export async function suggestEmployees(query: string, storeId?: string) {
  const who = await access();
  const needle = employeeNameKey(query);
  if (needle.length < 1) return [];
  const scope = storeIdWhere(who);
  const people = await prisma.employee.findMany({
    where: {
      active: true,
      name: { contains: query.trim(), mode: "insensitive" },
      ...(storeId ? { storeId } : {}),
      ...(scope ? { store: scope } : {}),
    },
    include: { store: true },
    orderBy: { name: "asc" },
    take: 8,
  });
  return people.map((person) => ({
      id: person.id,
      name: person.name,
      position: person.position,
      storeId: person.storeId,
      storeNumber: person.store.number,
    }));
}

function activeFlag(value: string | undefined) {
  if (!value) return true;
  const text = value.trim().toLowerCase();
  if (["no", "false", "0", "inactive"].includes(text)) return false;
  return true;
}

export async function importEmployeeCsv(csv: string) {
  await requireEmployeeRosterWriter();
  const snapshot = readRosterTable(parseCsv(csv)).people;
  const saved = await saveEmployeeRows(snapshot, "manual");
  await refreshRosterPositions();
  return saved;
}

async function saveEmployeeRows(
  rows: { store: string; name: string; position: string; employeeId: string; active: boolean }[],
  source: "manual" | "qsrsoft",
) {
  const stores = await prisma.store.findMany();
  const byNumber = new Map(stores.map((store) => [store.number, store]));
  let added = 0;
  let updated = 0;
  for (const row of rows) {
    const store = byNumber.get(normalizeStoreNumber(row.store));
    const name = row.name.trim().replace(/\s+/g, " ");
    if (!store || name.length < 2) continue;
    const externalId = row.employeeId.trim() || null;
    const display = (current?: string) => chooseDisplayName(name, current);
    const people = await prisma.employee.findMany({ where: { storeId: store.id } });
    const match = externalId
      ? people.find((person) => person.externalId === externalId)
      : people.find((person) => employeeNameKey(person.name) === employeeNameKey(name));
    if (match) {
      await prisma.employee.update({
        where: { id: match.id },
        data: {
          name: display(match.name),
          position: row.position.trim().slice(0, 80) || match.position,
          active: row.active,
          externalId: externalId ?? match.externalId,
          source,
        },
      });
      updated += 1;
    } else {
      await prisma.employee.create({
        data: {
          storeId: store.id,
          name: display(),
          position: row.position.trim().slice(0, 80),
          active: row.active,
          externalId,
          source,
        },
      });
      added += 1;
    }
  }
  const linked = await linkEmployees();
  return { added, updated, ...linked };
}

export async function addEmployee(input: { storeId: string; name: string; position: string }, scope?: Access) {
  await requireEmployeeRosterWriter(scope);
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2) throw new Error("Enter a name.");
  const store = await prisma.store.findUnique({ where: { id: input.storeId } });
  if (!store) throw new Error("Choose a restaurant.");
  const people = await prisma.employee.findMany({ where: { storeId: store.id } });
  if (people.some((person) => employeeNameKey(person.name) === employeeNameKey(name))) {
    throw new Error(`${name} is already at ${store.number}.`);
  }
  await prisma.employee.create({
    data: { storeId: store.id, name: name.slice(0, 80), position: input.position.trim().slice(0, 80), source: "manual", active: true },
  });
  return linkEmployees();
}

export async function updateEmployee(id: string, input: { name: string; position: string; storeId: string }, scope?: Access) {
  await requireEmployeeRosterWriter(scope);
  const current = await prisma.employee.findUnique({ where: { id } });
  if (!current) throw new Error("That employee is not on the roster.");
  const name = input.name.trim().replace(/\s+/g, " ");
  if (name.length < 2) throw new Error("Enter a name.");
  const store = await prisma.store.findUnique({ where: { id: input.storeId } });
  if (!store) throw new Error("Choose a restaurant.");
  const people = await prisma.employee.findMany({ where: { storeId: store.id } });
  if (people.some((person) => person.id !== current.id && employeeNameKey(person.name) === employeeNameKey(name))) {
    throw new Error(`${name} is already at ${store.number}.`);
  }
  await prisma.employee.update({
    where: { id },
    data: { name: name.slice(0, 80), position: input.position.trim().slice(0, 80), storeId: store.id },
  });
  return linkEmployees();
}

export async function setEmployeeActive(id: string, active: boolean, scope?: Access) {
  await requireEmployeeRosterWriter(scope);
  await prisma.employee.update({ where: { id }, data: { active } });
}

export async function positionChoices() {
  const rows = await prisma.employee.findMany({ distinct: ["position"], select: { position: true }, orderBy: { position: "asc" } });
  return [...new Set([...MAPPED_POSITIONS, ...rows.map((row) => row.position.trim()).filter(Boolean)])].sort((a, b) =>
    a.localeCompare(b, "en", { sensitivity: "base" }),
  );
}

export async function refreshRosterPositions() {
  const examples: { kind: string; name: string; from: string; to: string }[] = [];
  const note = (kind: string, name: string, from: string, to: string) => {
    if (examples.length < 8) examples.push({ kind, name, from, to });
  };
  let employees = 0;
  let trainees = 0;
  let trainers = 0;
  for (const person of await prisma.employee.findMany()) {
    const next = mapJobTitle(person.position);
    if (!next || next === person.position) continue;
    await prisma.employee.update({ where: { id: person.id }, data: { position: next } });
    employees += 1;
    note("employee", person.name, person.position, next);
  }
  const traineeRows = await prisma.trainee.findMany({ where: { employeeId: { not: null } }, include: { employee: true } });
  for (const person of traineeRows) {
    const next = person.employee?.position ?? "";
    if (!next || next === person.position) continue;
    await prisma.trainee.update({ where: { id: person.id }, data: { position: next } });
    trainees += 1;
    note("trainee", person.name, person.position, next);
  }
  const trainerRows = await prisma.staff.findMany({ where: { employeeId: { not: null } }, include: { employee: true } });
  for (const person of trainerRows) {
    if (person.rosterSource !== "csv" || !person.active || !person.employee?.active) continue;
    const next = rosterTrainerPosition(person.employee.position);
    if (!next || next === person.position) continue;
    await prisma.staff.update({ where: { id: person.id }, data: { position: next, isGm: next === "General Manager" } });
    trainers += 1;
    note("trainer", person.name, person.position, next);
  }
  return { employees, trainees, trainers, changed: employees + trainees + trainers, examples };
}

export function linkedPosition(person: { position: string; employee?: { position: string } | null }) {
  return person.employee?.position?.trim() || person.position;
}

export async function recentRosterNotes() {
  const dismissal = await prisma.rosterCorrectionDismissal.findUnique({ where: { id: "roster" } });
  return prisma.rosterCorrection.findMany({
    where: dismissal ? { createdAt: { gt: dismissal.dismissedAt } } : undefined,
    orderBy: { createdAt: "desc" },
    take: 40,
  });
}

export async function dismissRosterCorrections() {
  await requireEmployeeRosterWriter();
  const dismissedAt = new Date();
  await prisma.rosterCorrectionDismissal.upsert({
    where: { id: "roster" },
    create: { id: "roster", dismissedAt },
    update: { dismissedAt },
  });
}

export async function normalizeStoredPersonNames() {
  const examples: { kind: string; from: string; to: string }[] = [];
  const note = (kind: string, from: string, to: string) => {
    if (examples.length < 15) examples.push({ kind, from, to });
  };
  let employees = 0;
  let trainees = 0;
  let trainers = 0;
  for (const person of await prisma.employee.findMany()) {
    const next = titleCasePersonName(person.name);
    if (!next || next === person.name) continue;
    await prisma.employee.update({ where: { id: person.id }, data: { name: next } });
    employees += 1;
    note("employee", person.name, next);
  }
  for (const person of await prisma.trainee.findMany()) {
    const next = titleCasePersonName(person.name);
    if (!next || next === person.name) continue;
    await prisma.trainee.update({ where: { id: person.id }, data: { name: next } });
    trainees += 1;
    note("trainee", person.name, next);
  }
  for (const person of await prisma.staff.findMany()) {
    const next = titleCasePersonName(person.name);
    if (!next || next === person.name) continue;
    await prisma.staff.update({ where: { id: person.id }, data: { name: next } });
    trainers += 1;
    note("trainer", person.name, next);
  }
  return { employees, trainees, trainers, examples };
}

export type RosterList = "active" | "all" | "only";

export function rosterList(value: string | undefined): RosterList {
  if (value === "only") return "only";
  if (value === "1" || value === "all") return "all";
  return "active";
}

export function rosterListParam(list: RosterList) {
  if (list === "all") return "1";
  if (list === "only") return "only";
  return "";
}

export function employeeOnRosterList(active: boolean, list: RosterList) {
  if (list === "only") return !active;
  if (list === "active") return active;
  return true;
}

export async function employeeRosterWriteBlocked(cookieHeader: string | null) {
  const pattern = new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`);
  const match = pattern.exec(cookieHeader ?? "");
  let token: string | null = null;
  if (match) {
    try {
      token = decodeURIComponent(match[1]);
    } catch {
      token = match[1];
    }
  }
  const session = await verifySessionToken(token);
  if (!session || session.role === "admin" || session.role === "owner") return false;
  if (session.role !== "user") return true;
  const user = await prisma.appUser.findUnique({ where: { id: session.userId }, select: { role: true } });
  return user?.role !== "ADMIN";
}

export async function listEmployees(scope?: Access) {
  const who = scope ?? (await access());
  if (!canViewEmployeeRoster(who)) throw new Error("You cannot open the employee roster.");
  const stores = storeIdWhere(who);
  return prisma.employee.findMany({
    where: stores ? { storeId: stores.id } : undefined,
    include: { store: true },
    orderBy: [{ store: { number: "asc" } }, { name: "asc" }],
  });
}
