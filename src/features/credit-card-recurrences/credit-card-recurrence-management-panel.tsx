import { FixedCostManagement } from "../fixed-costs/fixed-cost-management";
import type { CreditCardRecurrence } from "./credit-card-recurrence";
import { getCreditCardRecurrenceStorage } from "./credit-card-recurrence-collection";
import {
  changeCreditCardRecurrenceCategory,
  endCreditCardRecurrence,
} from "./credit-card-recurrence-management";

export function CreditCardRecurrenceManagement({
  recurrence,
}: {
  recurrence: CreditCardRecurrence;
}) {
  return (
    <FixedCostManagement
      currentCategory={recurrence.category}
      endMessage="Charges after today will be cancelled. Today's charge and earlier records will stay in your history."
      onChangeCategory={async (category) =>
        changeCreditCardRecurrenceCategory(
          await getCreditCardRecurrenceStorage(),
          recurrence.id,
          category,
        )
      }
      onEnd={async () =>
        endCreditCardRecurrence(
          await getCreditCardRecurrenceStorage(),
          recurrence.id,
        )
      }
    />
  );
}
