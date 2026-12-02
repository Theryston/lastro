import { createContext } from "react";

import type { RecurrenceEdit } from "./recurrence-edit";

export type RecurrenceReviewDraft = {
  id: string;
  kind: "bank" | "card";
  recurrenceId: string;
  edit: RecurrenceEdit;
};

export const RecurrenceReviewContext = createContext<{
  draft: RecurrenceReviewDraft | undefined;
  setDraft: (draft: RecurrenceReviewDraft) => void;
} | null>(null);
