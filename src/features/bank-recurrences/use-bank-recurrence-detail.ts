import { getLocalDateKey } from "../../shared/finance/local-date";
import { useLocalToday } from "../../shared/ui/use-local-today";
import { getBankAccountName } from "../bank-accounts/bank-account";
import { useBankAccounts } from "../bank-accounts/use-bank-accounts";
import { useBankTransactions } from "../bank-transactions/use-bank-transactions";
import { useBankRecurrences } from "./use-bank-recurrences";

export function useBankRecurrenceDetail(recurrenceId: string) {
  const recurrences = useBankRecurrences();
  const accounts = useBankAccounts();
  const ledger = useBankTransactions();
  const today = getLocalDateKey(useLocalToday());

  if (
    recurrences.status === "loading" ||
    accounts.status === "loading" ||
    ledger.status === "loading"
  ) {
    return { status: "unavailable", message: "Loading fixed cost…" } as const;
  }
  if (recurrences.status !== "ready" || ledger.status !== "ready") {
    return {
      status: "unavailable",
      message: "Could not load fixed costs.",
    } as const;
  }

  const recurrence = recurrences.recurrences.find(
    ({ id }) => id === recurrenceId,
  );
  if (!recurrence) {
    return {
      status: "unavailable",
      message: "This fixed cost could not be found.",
    } as const;
  }

  const registeredAccounts =
    accounts.status === "ready" ? accounts.accounts : [];
  const account = registeredAccounts.find(
    ({ id }) => id === recurrence.accountId,
  );
  return {
    status: "ready" as const,
    recurrence,
    transactions: ledger.transactions,
    skips: recurrences.skips,
    today,
    accountName: account
      ? getBankAccountName(account, registeredAccounts)
      : "Account unavailable",
  };
}
