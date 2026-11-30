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

export function formatLocalDate(date: Date) {
  return dateFormat.format(toUtcCalendarDate(date));
}

export function formatDateOnly(date: string) {
  return dateFormat.format(new Date(date + "T00:00:00Z"));
}

export function formatDateOnlyMonth(date: string) {
  return monthFormat.format(new Date(date + "T00:00:00Z"));
}
