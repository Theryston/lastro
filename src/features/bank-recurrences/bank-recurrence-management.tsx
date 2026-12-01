import { FixedCostManagement } from "../fixed-costs/fixed-cost-management";
import type { BankRecurrence } from "./bank-recurrence";
import {
  changeBankRecurrenceCategory,
  endBankRecurrence,
  getBankRecurrenceCollection,
} from "./bank-recurrence-collection";

export function BankRecurrenceManagement({
  recurrence,
}: {
  recurrence: BankRecurrence;
}) {
  return (
    <FixedCostManagement
      currentCategory={recurrence.category}
      endMessage="Future scheduled charges will be cancelled. Charges due today or earlier stay open. Confirmed and skipped charges stay in your history."
      onChangeCategory={async (category) =>
        changeBankRecurrenceCategory(
          await getBankRecurrenceCollection(),
          recurrence.id,
          category,
        )
      }
      onEnd={async () =>
        endBankRecurrence(await getBankRecurrenceCollection(), recurrence.id)
      }
    />
  );
}
