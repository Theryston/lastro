import { useEffect, useState } from "react";

import type { CreditCard } from "./credit-card";
import { getCreditCardCollection } from "./credit-card-collection";

type CreditCardsState =
  { status: "loading" | "failed" } | { status: "ready"; cards: CreditCard[] };

export function useCreditCards() {
  const [state, setState] = useState<CreditCardsState>({ status: "loading" });

  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | undefined;

    void getCreditCardCollection()
      .then(async (collection) => {
        await collection.preload();
        if (!mounted) return;

        function refreshCards() {
          const cards = collection.toArray.sort(
            (first, second) =>
              first.registrationOrder - second.registrationOrder,
          );
          setState({ status: "ready", cards });
        }

        const subscription = collection.subscribeChanges(refreshCards, {
          includeInitialState: false,
        });
        unsubscribe = () => subscription.unsubscribe();
        refreshCards();
      })
      .catch((error: unknown) => {
        if (!mounted) return;
        console.error("Lastro could not load credit cards.", error);
        setState({ status: "failed" });
      });

    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, []);

  return state;
}
