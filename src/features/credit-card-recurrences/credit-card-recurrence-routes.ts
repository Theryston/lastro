import type { CreditCardRecurrenceChargeLink } from "../credit-cards/credit-card-purchase";

export function getCreditCardRecurrenceHref(
  recurrenceId: string,
  scheduledDate?: string,
) {
  return {
    pathname: "/credit-card-recurrences/[recurrenceId]" as const,
    params: { recurrenceId, scheduledDate },
  };
}

export function getCreditCardRecurrenceChargeHref({
  recurrenceId,
  scheduledDate,
}: CreditCardRecurrenceChargeLink) {
  return {
    pathname:
      "/credit-card-recurrences/[recurrenceId]/charges/[scheduledDate]" as const,
    params: { recurrenceId, scheduledDate },
  };
}
