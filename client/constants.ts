import type { Priority, Status } from "../shared/types.js";

// Runtime counterpart of shared/types.ts (the dev server only serves client/ and
// server/api/, so shared/ holds types only). Keep in sync with server/domain.ts.

export const STATUSES: Status[] = ["todo", "in_progress", "done"];
export const PRIORITIES: Priority[] = ["low", "medium", "high"];

export const STATUS_LABEL: Record<Status, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  done: "Done",
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
};
