import { notify } from "mates-ui";
import { whoami } from "../server/api/auth.js";
import type { PublicUser, Status, Task, UserRef } from "../shared/types.js";

/**
 * Shared helpers only. No atoms at module scope (mates forbids creating
 * atoms/effects in ES module scope); components create their own state.
 */

export async function fetchMe(): Promise<PublicUser | null> {
  try {
    return (await whoami()).user ?? null;
  } catch {
    return null;
  }
}

// ── Toasts ────────────────────────────────────────────────────────────────

export function errorMessage(error: unknown): string {
  const fields = (error as { fields?: Record<string, string> } | null)?.fields;
  const first = fields ? Object.values(fields)[0] : undefined;
  if (first) return String(first);
  return error instanceof Error && error.message ? error.message : "Something went wrong";
}

export function showError(error: unknown): void {
  notify(errorMessage(error), { variant: "error" });
}

export function showSuccess(message: string): void {
  notify(message, { variant: "success" });
}

// ── Live updates ──────────────────────────────────────────────────────────

export const CHANGED_EVENT = "jira:changed";

export type ChangedDetail = { projectId?: number; what?: string; id?: number };

/** Tell every mounted view that data changed (local edits and socket pushes). */
export function emitChanged(detail: ChangedDetail = {}): void {
  window.dispatchEvent(new CustomEvent<ChangedDetail>(CHANGED_EVENT, { detail }));
}

/** Subscribe to {@link emitChanged}. Returns the unsubscribe function. */
export function listenChanged(handler: (detail: ChangedDetail) => void): () => void {
  const fn = (e: Event) => handler((e as CustomEvent<ChangedDetail>).detail ?? {});
  window.addEventListener(CHANGED_EVENT, fn);
  return () => window.removeEventListener(CHANGED_EVENT, fn);
}

/** Ask the app shell to open the "Create project" dialog from anywhere. */
export const NEW_PROJECT_EVENT = "jira:new-project";
export const openNewProject = (): void => {
  window.dispatchEvent(new Event(NEW_PROJECT_EVENT));
};

// ── Formatting ────────────────────────────────────────────────────────────

export const avatarUrl = (avatar: string | null | undefined): string | undefined =>
  avatar ? `/rest/files/${avatar}` : undefined;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-05" → "5 Dec" (adds the year when it is not the current one). */
export function formatDue(value: string | null): string {
  if (!value) return "";
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return value;
  const label = `${d} ${MONTHS[m - 1]}`;
  return y === new Date().getFullYear() ? label : `${label} ${y}`;
}

export type DueState = "overdue" | "soon" | "later" | "none";

export function dueState(task: Pick<Task, "dueDate" | "status">): DueState {
  if (!task.dueDate) return "none";
  if (task.status === "done") return "later";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [y, m, d] = task.dueDate.split("-").map(Number);
  const days = Math.round((new Date(y!, m! - 1, d).getTime() - today.getTime()) / 86_400_000);
  if (days < 0) return "overdue";
  return days <= 2 ? "soon" : "later";
}

/** Stable accent colour per project key. */
const TILE_COLORS = ["#0C66E4", "#6E5DC6", "#1F845A", "#C25100", "#CD519D", "#206A83", "#AE2E24", "#5E4DB2"];
export function tileColor(key: string): string {
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return TILE_COLORS[hash % TILE_COLORS.length]!;
}

export const statusClass = (s: Status) => `st st--${s}`;

/** NativeSelect items for people pickers: 0 means "Unassigned". */
export function personItems(people: UserRef[]): number[] {
  return [0, ...people.map((p) => p.id)];
}

export function personLabeler(people: UserRef[], emptyLabel = "Unassigned") {
  return (item: string | number) => (item === 0 ? emptyLabel : (people.find((p) => p.id === item)?.name ?? "Unknown"));
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
