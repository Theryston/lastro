import { useCollectionItems } from "../../shared/persistence/use-registered-items";
import { getBankRecurrenceCollection } from "./bank-recurrence-collection";
import { getBankRecurrenceSkipCollection } from "./bank-recurrence-skip-collection";

export function useBankRecurrences() {
  const recurrences = useCollectionItems(
    getBankRecurrenceCollection,
    "Lastro could not load bank recurrences.",
  );
  const skips = useCollectionItems(
    getBankRecurrenceSkipCollection,
    "Lastro could not load skipped bank charges.",
  );

  if (recurrences.status === "failed" || skips.status === "failed") {
    return { status: "failed" } as const;
  }
  if (recurrences.status !== "ready" || skips.status !== "ready") {
    return { status: "loading" } as const;
  }
  return {
    status: "ready",
    recurrences: recurrences.items,
    skips: skips.items,
  } as const;
}
