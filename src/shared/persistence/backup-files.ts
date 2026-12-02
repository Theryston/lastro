import { requireNativeModule } from "expo";

type DatabaseSelection = { active: string; pending: string | null };

export const backupFiles = requireNativeModule<{
  saveBackup: (name: string, suggestedName: string) => Promise<boolean>;
  pickBackup: (name: string) => Promise<string | null>;
  getDatabaseSelection: (baseName: string) => Promise<DatabaseSelection>;
  scheduleRestore: (baseName: string, stagedName: string) => Promise<void>;
  finishRestore: (baseName: string, succeeded: boolean) => Promise<void>;
}>("LastroBackup");
