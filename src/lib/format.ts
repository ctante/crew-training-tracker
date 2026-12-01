const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

export function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function shiftMonth(monthKey: string, delta: number): string {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function currentMonthKey(): string {
  return todayIso().slice(0, 7);
}

export const SESSION_RANGES = [
  "today",
  "yesterday",
  "tomorrow",
  "this-week",
  "last-week",
  "next-week",
  "this-month",
  "custom",
] as const;

export type SessionRange = (typeof SESSION_RANGES)[number];

function mondayOf(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay();
  const fromMonday = weekday === 0 ? 6 : weekday - 1;
  return addDays(iso, -fromMonday);
}

export function monthBounds(iso: string): { start: string; end: string } {
  const [year, month] = iso.split("-").map(Number);
  const start = `${year}-${String(month).padStart(2, "0")}-01`;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const end = `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
  return { start, end };
}

export function sessionWindow(
  today: string,
  range: string | undefined,
  from?: string,
  to?: string,
): { range: SessionRange; start: string; end: string } {
  const key: SessionRange = SESSION_RANGES.includes(range as SessionRange) ? (range as SessionRange) : "today";
  if (key === "yesterday") {
    const day = addDays(today, -1);
    return { range: key, start: day, end: day };
  }
  if (key === "tomorrow") {
    const day = addDays(today, 1);
    return { range: key, start: day, end: day };
  }
  if (key === "this-week" || key === "last-week" || key === "next-week") {
    const offset = key === "last-week" ? -7 : key === "next-week" ? 7 : 0;
    const start = addDays(mondayOf(today), offset);
    return { range: key, start, end: addDays(start, 6) };
  }
  if (key === "this-month") {
    const bounds = monthBounds(today);
    return { range: key, ...bounds };
  }
  if (key === "custom") {
    const start = /^\d{4}-\d{2}-\d{2}$/.test(from ?? "") ? from! : today;
    const end = /^\d{4}-\d{2}-\d{2}$/.test(to ?? "") ? to! : start;
    return start <= end ? { range: key, start, end } : { range: key, start: end, end: start };
  }
  return { range: "today", start: today, end: today };
}

export function monthGrid(monthKey: string): Array<string | null> {
  const [year, month] = monthKey.split("-").map(Number);
  const first = new Date(Date.UTC(year, month - 1, 1));
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: Array<string | null> = [];
  for (let i = 0; i < first.getUTCDay(); i += 1) cells.push(null);
  for (let day = 1; day <= days; day += 1) {
    cells.push(
      `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    );
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function utcDate(iso: string): Date {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

export function formatLongDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(utcDate(iso));
}

export function formatShortDate(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(utcDate(iso));
}

export function formatMonth(monthKey: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(utcDate(`${monthKey}-01`));
}

export function parseLooseDate(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const long = raw.match(/([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})/);
  if (long) {
    const month = MONTHS.indexOf(long[1].toLowerCase()) + 1;
    if (!month) return null;
    return padDate(Number(long[3]), month, Number(long[2]));
  }
  const slash = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (slash) return padDate(Number(slash[3]), Number(slash[1]), Number(slash[2]));
  return null;
}

function padDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseTimeMinutes(time: string | null | undefined): number | null {
  if (!time) return null;
  const hours = time.match(/(\d+)\s*hr/i);
  const minutes = time.match(/(\d+)\s*min/i);
  if (!hours && !minutes) return null;
  return (hours ? Number(hours[1]) * 60 : 0) + (minutes ? Number(minutes[1]) : 0);
}

export function formatMinutes(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours && minutes) return `${hours} hr ${minutes} min`;
  if (hours) return `${hours} hr`;
  return `${minutes} min`;
}

export function normalizeStoreNumber(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (!digits) return input.trim();
  return digits.padStart(5, "0");
}

export function storeLabel(number: string): string {
  return number;
}

export function parseCompletedFlag(value: string): boolean {
  const flag = value.trim().toLowerCase();
  return ["true", "yes", "y", "1", "x", "checked", "complete", "completed"].includes(flag);
}

export function splitTitles(value: string): string[] {
  return value
    .split("|")
    .map((part) => part.replace(/^[\s\-⁃–—]+/, "").trim())
    .filter(Boolean);
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function one(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export function many(value: string | string[] | undefined): string[] {
  if (!value) return [];
  const raw = Array.isArray(value) ? value : [value];
  return raw.flatMap((item) => item.split(",")).map((item) => item.trim()).filter(Boolean);
}

export function daysBetween(start: string, end: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return null;
  const from = Date.parse(`${start}T00:00:00Z`);
  const to = Date.parse(`${end}T00:00:00Z`);
  return Math.round((to - from) / 86_400_000);
}

export function formatDateTimeEt(iso: string): string {
  const text = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
  return `${text} ET`;
}

export function selectReportStores(input: {
  role: "admin" | "store";
  ownStore?: string;
  requested: string[];
  entireOrg: boolean;
  known: string[];
  none?: boolean;
}): string[] {
  if (input.role === "store") return input.ownStore ? [input.ownStore] : [];
  if (input.none) return [];
  if (input.entireOrg || input.requested.length === 0) return [...input.known];
  const known = new Set(input.known);
  const picked = input.requested.filter((number) => known.has(number));
  return picked.length ? picked : [...input.known];
}

export function withParams(
  path: string,
  current: Record<string, string>,
  patch: Record<string, string | null | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...current, ...patch })) {
    if (value) params.set(key, value);
  }
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}
