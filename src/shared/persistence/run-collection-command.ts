import {
  preloadRecoverableCollection,
  type RecoverableCollection,
} from "./preload-recoverable-collection";

const pendingCommands = new WeakMap<RecoverableCollection, Promise<void>>();

export function runCollectionCommand<Result>(
  collection: RecoverableCollection,
  operation: () => Promise<Result>,
) {
  const command = (pendingCommands.get(collection) ?? Promise.resolve()).then(
    async () => {
      await preloadRecoverableCollection(collection);
      return operation();
    },
  );
  pendingCommands.set(
    collection,
    command.then(
      () => {},
      () => {},
    ),
  );
  return command;
}
