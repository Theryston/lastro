export type RecoverableCollection = {
  status: string;
  preload: () => Promise<void>;
  cleanup: () => Promise<void>;
};

const pendingRecovery = new WeakMap<RecoverableCollection, Promise<void>>();

export function preloadRecoverableCollection(
  collection: RecoverableCollection,
) {
  const recovery = pendingRecovery.get(collection);
  if (recovery) return recovery;
  if (collection.status !== "crashed") return collection.preload();

  // TanStack requires a new sync run after a persistence crash.
  const restart = collection
    .cleanup()
    .then(() => collection.preload())
    .finally(() => pendingRecovery.delete(collection));
  pendingRecovery.set(collection, restart);
  return restart;
}
