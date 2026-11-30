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

export function isLocalDateKey(value: string) {
  return parseLocalDateInput(formatLocalDateInput(value)) === value;
}
