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

export function formatDateOnly(date: string) {
  return dateFormat.format(new Date(date + "T00:00:00Z"));
}

export function formatDateOnlyMonth(date: string) {
  return monthFormat.format(new Date(date + "T00:00:00Z"));
}
