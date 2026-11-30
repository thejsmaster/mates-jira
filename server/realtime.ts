import { publishToRoom } from "mates-fullstack";
import { all } from "./db/db.js";

/** Every signed-in connection joins its own room (see server/socket/live.ts). */
export const userRoom = (userId: number) => `user-${userId}`;

/**
 * Tell everyone who can see a project (members, lead, admins) that something
 * changed. Clients refetch what they are showing.
 */
export function notifyProject(projectId: number, what: "task" | "project" = "task", id?: number): void {
  const people = all<{ id: number }>(
    `select id from users where role = 'admin'
     union select user_id from project_members where project_id = ?
     union select lead_id from projects where id = ? and lead_id is not null`,
    projectId,
    projectId,
  );
  const payload = { projectId, what, id, at: Date.now() };
  for (const person of people) publishToRoom(userRoom(person.id), "changed", payload);
}
