import type { BankRecurrenceCharge } from "./bank-recurrence";

export function getBankRecurrenceHref(recurrenceId: string) {
  return {
    pathname: "/bank-recurrences/[recurrenceId]" as const,
    params: { recurrenceId },
  };
}

export function getBankRecurrenceChargeHref({
  recurrenceId,
  scheduledDate,
}: Pick<BankRecurrenceCharge, "recurrenceId" | "scheduledDate">) {
  return {
    pathname:
      "/bank-recurrences/[recurrenceId]/charges/[scheduledDate]" as const,
    params: { recurrenceId, scheduledDate },
  };
}
