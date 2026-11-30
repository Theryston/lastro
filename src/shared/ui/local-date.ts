const dateFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const monthFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});

function toUtcCalendarDate(date: Date) {
  // Preserve the device's calendar fields when its time zone changes.
  const calendarDate = new Date(0);
  calendarDate.setUTCFullYear(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  );
  return calendarDate;
}

export function getLocalDateKey(date = new Date()) {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatLocalDateInput(date: string) {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

export function parseLocalDateInput(date: string) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date.trim());
  if (!match) return undefined;

  const [, day, month, year] = match;
  const dateKey = `${year}-${month}-${day}`;
  const parsed = new Date(dateKey + "T00:00:00Z");
  if (
    year === "0000" ||
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== dateKey
  ) {
    return undefined;
  }
  return dateKey;
}

export function dateFromLocalKey(dateKey: string) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(0);
  date.setHours(0, 0, 0, 0);
  date.setFullYear(year, month - 1, day);
  return date;
}

export function formatLocalDate(date: Date) {
  return dateFormat.format(toUtcCalendarDate(date));
}

export function formatLocalMonth(date: Date) {
  return monthFormat.format(toUtcCalendarDate(date));
}

export function formatDateOnly(date: string) {
  return dateFormat.format(new Date(date + "T00:00:00Z"));
}

export function formatDateOnlyMonth(date: string) {
  return monthFormat.format(new Date(date + "T00:00:00Z"));
}
