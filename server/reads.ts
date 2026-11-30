/** Row → view-model mappers shared by the RPC modules in server/api. */
import { all, get } from "./db/db.js";
import { progressOf } from "./domain.js";
import {
  type PublicUser,
  type Priority,
  type Progress,
  type Project,
  type Status,
  type Subtask,
  type Task,
  type UserRef,
} from "../shared/types.js";

export type UserRow = {
  id: number;
  email: string;
  name: string;
  role: string;
  avatar: string | null;
  password_hash: string;
};

export const toPublicUser = (u: Omit<UserRow, "password_hash">): PublicUser => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  avatar: u.avatar,
});

export function userRef(id: number | null | undefined): UserRef | null {
  if (!id) return null;
  const u = get<{ id: number; name: string; avatar: string | null }>(
    "select id, name, avatar from users where id = ?",
    id,
  );
  return u ? { id: u.id, name: u.name, avatar: u.avatar } : null;
}

type ProjectRow = {
  id: number;
  key: string;
  name: string;
  description: string;
  lead_id: number | null;
  created_at: string;
};

export function projectProgress(projectId: number): Progress {
  const rows = all<{ status: string; n: number }>(
    "select status, count(*) as n from tasks where project_id = ? group by status",
    projectId,
  );
  const count = (s: Status) => Number(rows.find((r) => r.status === s)?.n ?? 0);
  const done = count("done");
  const inProgress = count("in_progress");
  const todo = count("todo");
  const total = done + inProgress + todo;
  return { total, done, inProgress, todo, percent: total ? Math.round((done / total) * 100) : 0 };
}

export function projectView(row: ProjectRow): Project {
  const members = all<{ id: number; name: string; avatar: string | null }>(
    `select u.id, u.name, u.avatar from project_members m
       join users u on u.id = m.user_id
      where m.project_id = ? order by u.name collate nocase`,
    row.id,
  );
  return {
    id: row.id,
    key: row.key,
    name: row.name,
    description: row.description,
    lead: userRef(row.lead_id),
    members,
    progress: projectProgress(row.id),
    createdAt: row.created_at,
  };
}

export function getProjectRow(id: number): ProjectRow | undefined {
  return get<ProjectRow>("select * from projects where id = ?", id);
}

type TaskRow = {
  id: number;
  project_id: number;
  number: number;
  title: string;
  description: string;
  status: string;
  priority: string;
  assignee_id: number | null;
  reporter_id: number | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
  project_key: string;
};

const TASK_SELECT = `select t.*, p.key as project_key from tasks t join projects p on p.id = t.project_id`;

export function subtasksOf(taskId: number): Subtask[] {
  return all<{ id: number; task_id: number; title: string; status: string; assignee_id: number | null }>(
    "select * from subtasks where task_id = ? order by id",
    taskId,
  ).map((s) => ({
    id: s.id,
    taskId: s.task_id,
    title: s.title,
    status: s.status as Status,
    assignee: userRef(s.assignee_id),
  }));
}

export function taskView(row: TaskRow): Task {
  const subtasks = subtasksOf(row.id);
  const status = row.status as Status;
  return {
    id: row.id,
    projectId: row.project_id,
    key: `${row.project_key}-${row.number}`,
    number: row.number,
    title: row.title,
    description: row.description,
    status,
    priority: row.priority as Priority,
    assignee: userRef(row.assignee_id),
    reporter: userRef(row.reporter_id),
    dueDate: row.due_date,
    subtasks,
    progress: progressOf(subtasks, status),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getTaskRow(id: number): TaskRow | undefined {
  return get<TaskRow>(`${TASK_SELECT} where t.id = ?`, id);
}

export function listTaskRows(projectId: number): TaskRow[] {
  return all<TaskRow>(`${TASK_SELECT} where t.project_id = ? order by t.number`, projectId);
}
