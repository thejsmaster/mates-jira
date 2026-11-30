import type { Priority, Status, Subtask } from "../shared/types.js";

// Keep in sync with client/constants.ts.
export const STATUSES: Status[] = ["todo", "in_progress", "done"];
export const PRIORITIES: Priority[] = ["low", "medium", "high"];

/** Task progress (0-100) from its subtasks. No subtasks: 0, or 100 once done. */
export function progressOf(subtasks: Pick<Subtask, "status">[], status: Status): number {
  if (subtasks.length === 0) return status === "done" ? 100 : 0;
  const done = subtasks.filter((s) => s.status === "done").length;
  return Math.round((done / subtasks.length) * 100);
}
