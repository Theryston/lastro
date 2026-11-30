import { useEffect, useState } from "react";

import { getBankAccountCollection } from "./bank-account-collection";
import type { BankAccount } from "./bank-account";

type BankAccountsState =
  | { status: "loading" | "failed" }
  | { status: "ready"; accounts: BankAccount[] };

export function useBankAccounts() {
  const [state, setState] = useState<BankAccountsState>({ status: "loading" });

  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | undefined;

    void getBankAccountCollection()
      .then(async (collection) => {
        await collection.preload();
        if (!mounted) return;

        function refreshAccounts() {
          const accounts = collection.toArray.sort(
            (first, second) =>
              first.registrationOrder - second.registrationOrder,
          );
          setState({ status: "ready", accounts });
        }

        const subscription = collection.subscribeChanges(refreshAccounts, {
          includeInitialState: false,
        });
        unsubscribe = () => subscription.unsubscribe();
        refreshAccounts();
      })
      .catch((error: unknown) => {
        if (!mounted) return;
        console.error("Lastro could not load bank accounts.", error);
        setState({ status: "failed" });
      });

    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, []);

  return state;
}
