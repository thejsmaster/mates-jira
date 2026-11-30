import { NotFoundError, ValidationError } from "mates-fullstack";
import { get, run, tx } from "../db/db.js";
import { requireProjectAccess } from "../guards.js";
import { getTaskRow, listTaskRows, taskView } from "../reads.js";
import { notifyProject } from "../realtime.js";
import { PRIORITIES, STATUSES } from "../domain.js";
import type { Priority, Status, Task } from "../../shared/types.js";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isMember(projectId: number, userId: number): boolean {
  return Boolean(
    get(
      `select 1 as ok from project_members where project_id = ? and user_id = ?
       union select 1 from projects where id = ? and lead_id = ?`,
      projectId,
      userId,
      projectId,
      userId,
    ),
  );
}

function checkAssignee(projectId: number, assigneeId: number | null | undefined): number | null | undefined {
  if (assigneeId === undefined) return undefined;
  if (assigneeId === null) return null;
  if (!isMember(projectId, assigneeId)) {
    throw new ValidationError("Assignee must be a project member", {
      fields: { assigneeId: "Add this person to the project first" },
    });
  }
  return assigneeId;
}

function checkStatus(status: unknown): Status | undefined {
  if (status === undefined) return undefined;
  if (!STATUSES.includes(status as Status)) throw new ValidationError("Invalid status");
  return status as Status;
}

function checkPriority(priority: unknown): Priority | undefined {
  if (priority === undefined) return undefined;
  if (!PRIORITIES.includes(priority as Priority)) throw new ValidationError("Invalid priority");
  return priority as Priority;
}

function checkDue(due: unknown): string | null | undefined {
  if (due === undefined) return undefined;
  if (due === null || due === "") return null;
  if (typeof due !== "string" || !DATE_RE.test(due)) {
    throw new ValidationError("Invalid due date", { fields: { dueDate: "Use YYYY-MM-DD" } });
  }
  return due;
}

function loadTask(id: number): Task {
  const row = getTaskRow(id);
  if (!row) throw new NotFoundError("Task not found");
  return taskView(row);
}

/** Loads a task and makes sure the caller may touch its project. */
function accessTask(id: number): { task: Task; userId: number } {
  const row = getTaskRow(id);
  if (!row) throw new NotFoundError("Task not found");
  const userId = requireProjectAccess(row.project_id);
  return { task: taskView(row), userId };
}

export async function listTasks(payload: { projectId: number }): Promise<Task[]> {
  requireProjectAccess(payload.projectId);
  return listTaskRows(payload.projectId).map(taskView);
}

export async function getTask(payload: { id: number }): Promise<Task> {
  return accessTask(payload.id).task;
}

export async function createTask(payload: {
  projectId: number;
  title: string;
  description?: string;
  status?: Status;
  priority?: Priority;
  assigneeId?: number | null;
  dueDate?: string | null;
}): Promise<Task> {
  const userId = requireProjectAccess(payload.projectId);
  const title = payload.title?.trim();
  if (!title) throw new ValidationError("Title is required", { fields: { title: "Enter a title" } });

  const status = checkStatus(payload.status) ?? "todo";
  const priority = checkPriority(payload.priority) ?? "medium";
  const assigneeId = checkAssignee(payload.projectId, payload.assigneeId) ?? null;
  const dueDate = checkDue(payload.dueDate) ?? null;

  const id = tx(() => {
    // Per-project counter gives MATE-1, MATE-2, ...
    run("update projects set task_counter = task_counter + 1 where id = ?", payload.projectId);
    const number = Number(
      get<{ task_counter: number }>("select task_counter from projects where id = ?", payload.projectId)!
        .task_counter,
    );
    return run(
      `insert into tasks (project_id, number, title, description, status, priority, assignee_id, reporter_id, due_date)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      payload.projectId,
      number,
      title,
      payload.description?.trim() ?? "",
      status,
      priority,
      assigneeId,
      userId,
      dueDate,
    ).lastId;
  });
  notifyProject(payload.projectId, "task", id);
  return loadTask(id);
}

export async function updateTask(payload: {
  id: number;
  title?: string;
  description?: string;
  status?: Status;
  priority?: Priority;
  assigneeId?: number | null;
  dueDate?: string | null;
}): Promise<Task> {
  const { task } = accessTask(payload.id);

  const title = payload.title !== undefined ? payload.title.trim() : task.title;
  if (!title) throw new ValidationError("Title is required", { fields: { title: "Enter a title" } });
  const status = checkStatus(payload.status) ?? task.status;
  const priority = checkPriority(payload.priority) ?? task.priority;
  const assigneeId = checkAssignee(task.projectId, payload.assigneeId);
  const dueDate = checkDue(payload.dueDate);

  run(
    `update tasks set title = ?, description = ?, status = ?, priority = ?, assignee_id = ?, due_date = ?,
            updated_at = datetime('now') where id = ?`,
    title,
    payload.description !== undefined ? payload.description.trim() : task.description,
    status,
    priority,
    assigneeId === undefined ? (task.assignee?.id ?? null) : assigneeId,
    dueDate === undefined ? task.dueDate : dueDate,
    task.id,
  );
  notifyProject(task.projectId, "task", task.id);
  return loadTask(task.id);
}

export async function deleteTask(payload: { id: number }): Promise<{ ok: true }> {
  const { task } = accessTask(payload.id);
  run("delete from tasks where id = ?", task.id);
  notifyProject(task.projectId, "task", task.id);
  return { ok: true };
}

// ── Subtasks ──────────────────────────────────────────────────────────────

function accessSubtask(id: number): { subtaskId: number; task: Task } {
  const row = get<{ id: number; task_id: number }>("select id, task_id from subtasks where id = ?", id);
  if (!row) throw new NotFoundError("Subtask not found");
  return { subtaskId: row.id, task: accessTask(row.task_id).task };
}

function touch(taskId: number): void {
  run("update tasks set updated_at = datetime('now') where id = ?", taskId);
}

export async function createSubtask(payload: {
  taskId: number;
  title: string;
  assigneeId?: number | null;
}): Promise<Task> {
  const { task } = accessTask(payload.taskId);
  const title = payload.title?.trim();
  if (!title) throw new ValidationError("Title is required", { fields: { title: "Enter a title" } });
  const assigneeId = checkAssignee(task.projectId, payload.assigneeId) ?? null;
  run("insert into subtasks (task_id, title, assignee_id) values (?, ?, ?)", task.id, title, assigneeId);
  touch(task.id);
  notifyProject(task.projectId, "task", task.id);
  return loadTask(task.id);
}

export async function updateSubtask(payload: {
  id: number;
  title?: string;
  status?: Status;
  assigneeId?: number | null;
}): Promise<Task> {
  const { subtaskId, task } = accessSubtask(payload.id);
  const current = get<{ title: string; status: string; assignee_id: number | null }>(
    "select title, status, assignee_id from subtasks where id = ?",
    subtaskId,
  )!;
  const title = payload.title !== undefined ? payload.title.trim() : current.title;
  if (!title) throw new ValidationError("Title is required", { fields: { title: "Enter a title" } });
  const status = checkStatus(payload.status) ?? current.status;
  const assigneeId = checkAssignee(task.projectId, payload.assigneeId);
  run(
    "update subtasks set title = ?, status = ?, assignee_id = ? where id = ?",
    title,
    status,
    assigneeId === undefined ? current.assignee_id : assigneeId,
    subtaskId,
  );
  touch(task.id);
  notifyProject(task.projectId, "task", task.id);
  return loadTask(task.id);
}

export async function deleteSubtask(payload: { id: number }): Promise<Task> {
  const { subtaskId, task } = accessSubtask(payload.id);
  run("delete from subtasks where id = ?", subtaskId);
  touch(task.id);
  notifyProject(task.projectId, "task", task.id);
  return loadTask(task.id);
}
