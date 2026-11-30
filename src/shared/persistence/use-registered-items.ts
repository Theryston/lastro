import type { Collection } from "@tanstack/db";
import { useEffect, useState } from "react";

type RegisteredCollection<Item extends { registrationOrder: number }> = Pick<
  Collection<Item, string>,
  "preload" | "subscribeChanges" | "toArray"
>;

type RegisteredItemsState<Item> =
  { status: "loading" | "failed" } | { status: "ready"; items: Item[] };

export function useRegisteredItems<Item extends { registrationOrder: number }>(
  getCollection: () => Promise<RegisteredCollection<Item>>,
  loadErrorMessage: string,
) {
  const [state, setState] = useState<RegisteredItemsState<Item>>({
    status: "loading",
  });

  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | undefined;

    void getCollection()
      .then(async (collection) => {
        await collection.preload();
        if (!mounted) return;

        function refreshItems() {
          const items = collection.toArray.sort(
            (first, second) =>
              first.registrationOrder - second.registrationOrder,
          );
          setState({ status: "ready", items });
        }

        const subscription = collection.subscribeChanges(refreshItems, {
          includeInitialState: false,
        });
        unsubscribe = () => subscription.unsubscribe();
        refreshItems();
      })
      .catch((error: unknown) => {
        if (!mounted) return;
        console.error(loadErrorMessage, error);
        setState({ status: "failed" });
      });

    return () => {
      mounted = false;
      unsubscribe?.();
    };
  }, [getCollection, loadErrorMessage]);

  return state;
}
