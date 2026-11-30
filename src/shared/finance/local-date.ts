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

export function isLocalDateOnOrAfter(value: string, earliestDate: string) {
  return isLocalDateKey(value) && value >= earliestDate;
}

export function getLocalCalendarMonth(today: Date, requestedMonth?: string) {
  const month =
    requestedMonth && isLocalDateKey(`${requestedMonth}-01`)
      ? requestedMonth
      : getLocalDateKey(today).slice(0, 7);
  const firstDate = `${month}-01`;
  const end = new Date(firstDate + "T00:00:00Z");
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return {
    month,
    firstDate,
    lastDate: end.toISOString().slice(0, 10),
    previousMonth: month > "0001-01" ? shiftMonth(firstDate, -1) : undefined,
    nextMonth: month < "9999-12" ? shiftMonth(firstDate, 1) : undefined,
  };
}

function shiftMonth(firstDate: string, offset: -1 | 1) {
  const date = new Date(firstDate + "T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}
