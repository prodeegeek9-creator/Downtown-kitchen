import { BUSINESS } from "./config";

/**
 * All business dates are Lagos calendar dates as "YYYY-MM-DD" strings.
 * Instants are plain epoch milliseconds. We shift by the fixed WAT offset
 * and read UTC fields, so results don't depend on the device's time zone.
 */
const OFFSET_MS = BUSINESS.timeZoneOffsetHours * 3600_000;
const DAY_MS = 86_400_000;

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type DayKey = string; // "2026-12-02"

function toLagos(ms: number) {
  return new Date(ms + OFFSET_MS);
}

export function dayKeyOf(ms: number): DayKey {
  return toLagos(ms).toISOString().slice(0, 10);
}

/** Epoch ms of 00:00 Lagos time on the given day. */
function startOfDay(day: DayKey): number {
  return Date.parse(`${day}T00:00:00Z`) - OFFSET_MS;
}

export function addDays(day: DayKey, n: number): DayKey {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

export function weekdayOf(day: DayKey): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

/** Ordering for `day` closes at cutoffHour on the evening before. */
export function cutoffFor(day: DayKey): number {
  return startOfDay(day) - DAY_MS + BUSINESS.cutoffHour * 3600_000;
}

export function isOrderable(day: DayKey, now: number): boolean {
  return now < cutoffFor(day);
}

export function isDeliveryDay(day: DayKey): boolean {
  return (BUSINESS.deliveryWeekdays as readonly number[]).includes(weekdayOf(day));
}

/** Delivery days from today (inclusive) covering the order-ahead window. */
export function upcomingDeliveryDays(now: number, count = BUSINESS.orderAheadDays): DayKey[] {
  const days: DayKey[] = [];
  let d = dayKeyOf(now);
  for (let i = 0; days.length < count && i < 40; i++, d = addDays(d, 1)) {
    if (isDeliveryDay(d)) days.push(d);
  }
  return days;
}

export function nextOrderableDay(now: number): DayKey {
  return upcomingDeliveryDays(now).find((d) => isOrderable(d, now)) ?? upcomingDeliveryDays(now)[0];
}

export function weekdayShort(day: DayKey) {
  return WEEKDAYS_SHORT[weekdayOf(day)];
}

export function weekdayLong(day: DayKey) {
  return WEEKDAYS_LONG[weekdayOf(day)];
}

export function dateShort(day: DayKey) {
  const d = new Date(`${day}T00:00:00Z`);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** "Today", "Tomorrow" or "Thursday". */
export function relativeDayName(day: DayKey, now: number) {
  const today = dayKeyOf(now);
  if (day === today) return "Today";
  if (day === addDays(today, 1)) return "Tomorrow";
  return weekdayLong(day);
}

export function timeOfDay(ms: number) {
  const d = toLagos(ms);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** e.g. "8:00 PM tonight", "8:00 PM Wed, Dec 2" */
export function describeCutoff(day: DayKey, now: number) {
  const cut = cutoffFor(day);
  const cutDay = dayKeyOf(cut);
  const today = dayKeyOf(now);
  if (cutDay === today) return `${timeOfDay(cut)} tonight`;
  if (cutDay === addDays(today, 1)) return `${timeOfDay(cut)} tomorrow`;
  return `${timeOfDay(cut)} ${weekdayShort(cutDay)}, ${dateShort(cutDay)}`;
}

export function formatCountdown(ms: number) {
  if (ms <= 0) return "closed";
  const totalMin = Math.floor(ms / 60_000);
  const d = Math.floor(totalMin / 1440);
  const h = Math.floor((totalMin % 1440) / 60);
  const m = totalMin % 60;
  if (d > 0) return `${d}d ${h}h left`;
  if (h > 0) return `${h}h ${m}m left`;
  return `${m}m left`;
}
