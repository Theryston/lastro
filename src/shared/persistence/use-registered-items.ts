import type { Collection } from "@tanstack/db";
import { useEffect, useState } from "react";

type ReadableCollection<Item extends object> = Pick<
  Collection<Item, string>,
  "preload" | "subscribeChanges" | "toArray"
>;

type CollectionItemsState<Item> =
  { status: "loading" | "failed" } | { status: "ready"; items: Item[] };

export function useCollectionItems<Item extends object>(
  getCollection: () => Promise<ReadableCollection<Item>>,
  loadErrorMessage: string,
  compare?: (first: Item, second: Item) => number,
) {
  const [state, setState] = useState<CollectionItemsState<Item>>({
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
          const items = collection.toArray;
          if (compare) items.sort(compare);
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
  }, [getCollection, loadErrorMessage, compare]);

  return state;
}

type RegisteredItem = { registrationOrder: number };

function compareRegistrationOrder(
  first: RegisteredItem,
  second: RegisteredItem,
) {
  return first.registrationOrder - second.registrationOrder;
}

export function useRegisteredItems<Item extends RegisteredItem>(
  getCollection: () => Promise<ReadableCollection<Item>>,
  loadErrorMessage: string,
) {
  return useCollectionItems(
    getCollection,
    loadErrorMessage,
    compareRegistrationOrder,
  );
}
