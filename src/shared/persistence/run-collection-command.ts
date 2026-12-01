type CommandCollection = { preload: () => Promise<void> };

const pendingCommands = new WeakMap<CommandCollection, Promise<void>>();

export function runCollectionCommand<Result>(
  collection: CommandCollection,
  operation: () => Promise<Result>,
) {
  const command = (pendingCommands.get(collection) ?? Promise.resolve()).then(
    async () => {
      await collection.preload();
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
