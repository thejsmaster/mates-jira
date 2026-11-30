export type Status = "todo" | "in_progress" | "done";
export type Priority = "low" | "medium" | "high";

/**
 * Types only. The dev server serves just client/ and server/api/ as modules,
 * so runtime values live in client/constants.ts and server/domain.ts.
 */
export type PublicUser = {
  id: number;
  email: string;
  name: string;
  role: string;
  avatar: string | null;
};

/** Minimal user reference embedded in projects / tasks. */
export type UserRef = {
  id: number;
  name: string;
  avatar: string | null;
};

export type Progress = {
  total: number;
  done: number;
  inProgress: number;
  todo: number;
  /** 0-100 */
  percent: number;
};

export type Project = {
  id: number;
  key: string;
  name: string;
  description: string;
  lead: UserRef | null;
  members: UserRef[];
  progress: Progress;
  createdAt: string;
};

export type Subtask = {
  id: number;
  taskId: number;
  title: string;
  status: Status;
  assignee: UserRef | null;
};

export type Task = {
  id: number;
  projectId: number;
  /** e.g. "MATE-12" */
  key: string;
  number: number;
  title: string;
  description: string;
  status: Status;
  priority: Priority;
  assignee: UserRef | null;
  reporter: UserRef | null;
  dueDate: string | null;
  subtasks: Subtask[];
  /** Subtask progress (0-100). A task without subtasks is 0, or 100 when done. */
  progress: number;
  createdAt: string;
  updatedAt: string;
};
