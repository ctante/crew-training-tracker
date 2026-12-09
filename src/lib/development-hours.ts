import { addDays } from "./format";

export const DEVELOPMENT_ACTIVITY = {
  en: "Development Activity",
  es: "Actividad de desarrollo",
} as const;

export type DevelopmentPerson = {
  id: string;
  entryId: string | null;
  rowKey: string;
  name: string;
  position: string;
  active: boolean;
  hours: string;
  trainingNeeded: string;
  comments: string;
  date: string;
};

export type DevelopmentStoreWeek = {
  id: string;
  number: string;
  notes: string;
  noteEntries: { date: string; notes: string }[];
  hoursTotal: number;
  people: DevelopmentPerson[];
};

export function preferredWeek(current: string, weeksWithWork: string[]): string {
  const weeks = [...new Set(weeksWithWork.filter(Boolean))].sort();
  if (weeks.includes(current)) return current;
  const past = weeks.filter((week) => week <= current);
  if (past.length) return past[past.length - 1];
  return weeks[0] ?? current;
}

export function mondayOf(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay();
  const delta = weekday === 0 ? -6 : 1 - weekday;
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function weekLabel(start: string): string {
  const end = addDays(start, 6);
  const short = (value: string) => {
    const [, month, day] = value.split("-");
    return `${month}/${day}`;
  };
  return `Week of ${short(start)}-${short(end)}`;
}

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const WEEKDAY_TITLE = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function developmentDayHeading(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, (month || 1) - 1, day || 1));
  const weekday = WEEKDAY_TITLE[date.getUTCDay()] ?? "Monday";
  return `${weekday}, ${MONTH_SHORT[(month || 1) - 1]} ${day}`;
}

function weekDayStamp(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = WEEKDAY[date.getUTCDay()] ?? "Mon";
  return `${weekday} ${String(month).padStart(2, "0")}/${String(day).padStart(2, "0")}`;
}

export function dueWeekLabel(start: string): string {
  return `Week of ${weekDayStamp(mondayOf(start))}`;
}

export function boardWeekLabel(start: string): string {
  const monday = mondayOf(start);
  return `Week of ${weekDayStamp(monday)} – ${weekDayStamp(addDays(monday, 6))}`;
}

export function nextWeek(current: string): string {
  return addDays(mondayOf(current), 7);
}

export function weekChoices(current: string, back = 1, forward = 4) {
  const start = mondayOf(current);
  const choices: { value: string; label: string }[] = [];
  for (let offset = -back; offset <= forward; offset += 1) {
    const value = addDays(start, offset * 7);
    choices.push({ value, label: dueWeekLabel(value) });
  }
  return choices;
}

export function parseWeekLabel(label: string, year = 2026): string | null {
  const match = /week of\s+(\d{1,2})\/(\d{1,2})\s*-\s*(\d{1,2})\/(\d{1,2})/i.exec(label.trim());
  if (!match) return null;
  const month = match[1].padStart(2, "0");
  const day = match[2].padStart(2, "0");
  return mondayOf(`${year}-${month}-${day}`);
}

export const HOUR_CHOICES = Array.from({ length: 20 }, (_, index) => {
  const value = (index + 1) / 2;
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
});

const HOUR_SET = new Set(HOUR_CHOICES);

export function convertHours(value: string): { hours: string; converted: boolean } {
  const trimmed = value.trim();
  if (!trimmed) return { hours: "", converted: true };
  const direct = normalizeHourToken(trimmed);
  if (direct && HOUR_SET.has(direct)) return { hours: direct, converted: true };
  const parts = trimmed.split("+").map((part) => part.trim()).filter(Boolean);
  if (parts.length > 0 && parts.every((part) => /^\d+(?:\.\d+)?$/.test(part))) {
    const sum = parts.reduce((total, part) => total + Number(part), 0);
    const formatted = normalizeHourToken(String(sum));
    if (formatted && HOUR_SET.has(formatted)) return { hours: formatted, converted: true };
  }
  return { hours: trimmed, converted: false };
}

function normalizeHourToken(value: string): string | null {
  if (!/^\d+(?:\.\d+)?$/.test(value)) return null;
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  const rounded = Math.round(number * 2) / 2;
  if (Math.abs(rounded - number) > 0.001) return null;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function developmentHours(value: string): number {
  const parts = value.split("+").map((part) => part.trim()).filter(Boolean);
  let total = 0;
  let any = false;
  for (const part of parts) {
    const number = Number(part);
    if (Number.isFinite(number)) {
      total += number;
      any = true;
    }
  }
  return any ? total : 0;
}

export function developmentDurationLabel(hours: string): string {
  const total = developmentHours(hours);
  if (!hours.trim() || total <= 0) return "";
  const whole = Math.floor(total + 1e-6);
  let minutes = Math.round((total - whole) * 60);
  let hoursCount = whole;
  if (minutes === 60) {
    hoursCount += 1;
    minutes = 0;
  }
  const parts: string[] = [];
  if (hoursCount === 1) parts.push("1 Hour");
  else if (hoursCount > 1) parts.push(`${hoursCount} Hours`);
  if (minutes === 1) parts.push("1 Minute");
  else if (minutes > 0) parts.push(`${minutes} Minutes`);
  return parts.join(" ");
}

export function formatHourTotal(value: number): string {
  if (!Number.isFinite(value) || value === 0) return "0";
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10);
}
