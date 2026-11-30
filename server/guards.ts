import { AuthError, ForbiddenError, NotFoundError, checkAuth, getAuth } from "mates-fullstack";
import { get } from "./db/db.js";

export function currentUserId(): number | null {
  const raw = getAuth()?.userId;
  if (raw === undefined || raw === null || raw === "") return null;
  const id = Number(raw);
  return Number.isFinite(id) ? id : null;
}

export function requireUserId(): number {
  checkAuth();
  const id = currentUserId();
  if (!id) throw new AuthError("Sign in required");
  return id;
}

export function isAdmin(userId: number): boolean {
  return get<{ role: string }>("select role from users where id = ?", userId)?.role === "admin";
}

/** Members, the project lead and admins can see and change a project. */
export function canAccessProject(userId: number, projectId: number): boolean {
  if (isAdmin(userId)) return true;
  const row = get(
    `select 1 as ok from projects p
      where p.id = ?
        and (p.lead_id = ? or exists (
          select 1 from project_members m where m.project_id = p.id and m.user_id = ?))`,
    projectId,
    userId,
    userId,
  );
  return Boolean(row);
}

export function requireProjectAccess(projectId: number): number {
  const userId = requireUserId();
  const exists = get("select 1 as ok from projects where id = ?", projectId);
  if (!exists) throw new NotFoundError("Project not found");
  if (!canAccessProject(userId, projectId)) {
    throw new ForbiddenError("You are not a member of this project");
  }
  return userId;
}

/** Only the project lead (or an admin) may edit settings or delete it. */
export function requireProjectLead(projectId: number): number {
  const userId = requireProjectAccess(projectId);
  const project = get<{ lead_id: number | null }>("select lead_id from projects where id = ?", projectId);
  if (project?.lead_id !== userId && !isAdmin(userId)) {
    throw new ForbiddenError("Only the project lead can do that");
  }
  return userId;
}
