import { NotFoundError, ValidationError } from "mates-fullstack";
import { all, get, run, tx } from "../db/db.js";
import { isAdmin, requireProjectAccess, requireProjectLead, requireUserId } from "../guards.js";
import { getProjectRow, projectView } from "../reads.js";
import { notifyProject } from "../realtime.js";
import type { Project } from "../../shared/types.js";

type ProjectRow = NonNullable<ReturnType<typeof getProjectRow>>;

const KEY_RE = /^[A-Z][A-Z0-9]{1,5}$/;

/** Projects the current user belongs to (admins see every project). */
export async function listProjects(_payload = {}): Promise<Project[]> {
  const userId = requireUserId();
  const rows = isAdmin(userId)
    ? all<ProjectRow>("select * from projects order by name collate nocase")
    : all<ProjectRow>(
        `select p.* from projects p
          where p.lead_id = ? or exists (
            select 1 from project_members m where m.project_id = p.id and m.user_id = ?)
          order by p.name collate nocase`,
        userId,
        userId,
      );
  return rows.map(projectView);
}

export async function getProject(payload: { id: number }): Promise<Project> {
  requireProjectAccess(payload.id);
  const row = getProjectRow(payload.id);
  if (!row) throw new NotFoundError("Project not found");
  return projectView(row);
}

function cleanMemberIds(ids: unknown, leadId: number): number[] {
  const wanted = Array.isArray(ids) ? ids.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
  const known = new Set(all<{ id: number }>("select id from users").map((u) => u.id));
  return [...new Set([leadId, ...wanted])].filter((id) => known.has(id));
}

export async function createProject(payload: {
  name: string;
  key: string;
  description?: string;
  memberIds?: number[];
}): Promise<Project> {
  const userId = requireUserId();
  const name = payload.name?.trim();
  const key = payload.key?.trim().toUpperCase();
  if (!name) throw new ValidationError("Name is required", { fields: { name: "Enter a project name" } });
  if (!key || !KEY_RE.test(key)) {
    throw new ValidationError("Invalid key", {
      fields: { key: "2-6 letters or digits, starting with a letter (e.g. MATE)" },
    });
  }
  if (get("select 1 as ok from projects where key = ?", key)) {
    throw new ValidationError("Key already used", { fields: { key: "That key is already in use" } });
  }

  const id = tx(() => {
    const { lastId } = run(
      "insert into projects (key, name, description, lead_id) values (?, ?, ?, ?)",
      key,
      name,
      payload.description?.trim() ?? "",
      userId,
    );
    for (const memberId of cleanMemberIds(payload.memberIds, userId)) {
      run("insert into project_members (project_id, user_id) values (?, ?)", lastId, memberId);
    }
    return lastId;
  });
  return projectView(getProjectRow(id)!);
}

export async function updateProject(payload: {
  id: number;
  name?: string;
  description?: string;
  leadId?: number;
  memberIds?: number[];
}): Promise<Project> {
  requireProjectLead(payload.id);
  const row = getProjectRow(payload.id);
  if (!row) throw new NotFoundError("Project not found");

  const name = payload.name !== undefined ? payload.name.trim() : row.name;
  if (!name) throw new ValidationError("Name is required", { fields: { name: "Enter a project name" } });
  const description = payload.description !== undefined ? payload.description.trim() : row.description;
  const leadId =
    payload.leadId && get("select 1 as ok from users where id = ?", payload.leadId)
      ? payload.leadId
      : (row.lead_id ?? requireUserId());

  tx(() => {
    run("update projects set name = ?, description = ?, lead_id = ? where id = ?", name, description, leadId, row.id);
    if (payload.memberIds || payload.leadId) {
      const current = all<{ user_id: number }>(
        "select user_id from project_members where project_id = ?",
        row.id,
      ).map((m) => m.user_id);
      const next = cleanMemberIds(payload.memberIds ?? current, leadId);
      run("delete from project_members where project_id = ?", row.id);
      for (const memberId of next) {
        run("insert into project_members (project_id, user_id) values (?, ?)", row.id, memberId);
      }
      // People who left the project no longer own its tasks.
      run(
        `update tasks set assignee_id = null where project_id = ?
           and assignee_id is not null and assignee_id not in (select user_id from project_members where project_id = ?)`,
        row.id,
        row.id,
      );
      run(
        `update subtasks set assignee_id = null
          where task_id in (select id from tasks where project_id = ?)
            and assignee_id is not null and assignee_id not in (select user_id from project_members where project_id = ?)`,
        row.id,
        row.id,
      );
    }
  });
  notifyProject(row.id, "project");
  return projectView(getProjectRow(row.id)!);
}

export async function deleteProject(payload: { id: number }): Promise<{ ok: true }> {
  requireProjectLead(payload.id);
  run("delete from projects where id = ?", payload.id);
  notifyProject(payload.id, "project");
  return { ok: true };
}
