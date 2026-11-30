/**
 * server/db/db.ts — SQLite via Node's built-in `node:sqlite` (no native deps).
 *
 * The handle is cached on globalThis so dev-server reloads reuse it, and is
 * closed through onFrameworkReset (see server/main.ts).
 */
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

interface DbGlobals {
  __matesJiraDb?: DatabaseSync;
}

const globals = globalThis as unknown as DbGlobals;

export function getSqlitePath(): string {
  return path.resolve(process.cwd(), process.env.SQLITE_PATH ?? "./data/jira.db");
}

/** Root folder for everything we persist on the local file system. */
export function getDataDir(): string {
  return path.dirname(getSqlitePath());
}

const SCHEMA = `
create table if not exists users (
  id integer primary key autoincrement,
  email text not null unique,
  name text not null,
  password_hash text not null,
  role text not null default 'member',
  avatar text,
  created_at text not null default (datetime('now'))
);

create table if not exists projects (
  id integer primary key autoincrement,
  key text not null unique,
  name text not null,
  description text not null default '',
  lead_id integer references users(id) on delete set null,
  task_counter integer not null default 0,
  created_at text not null default (datetime('now'))
);

create table if not exists project_members (
  project_id integer not null references projects(id) on delete cascade,
  user_id integer not null references users(id) on delete cascade,
  primary key (project_id, user_id)
);

create table if not exists tasks (
  id integer primary key autoincrement,
  project_id integer not null references projects(id) on delete cascade,
  number integer not null,
  title text not null,
  description text not null default '',
  status text not null default 'todo',
  priority text not null default 'medium',
  assignee_id integer references users(id) on delete set null,
  reporter_id integer references users(id) on delete set null,
  due_date text,
  created_at text not null default (datetime('now')),
  updated_at text not null default (datetime('now')),
  unique (project_id, number)
);

create table if not exists subtasks (
  id integer primary key autoincrement,
  task_id integer not null references tasks(id) on delete cascade,
  title text not null,
  status text not null default 'todo',
  assignee_id integer references users(id) on delete set null,
  created_at text not null default (datetime('now'))
);

create index if not exists idx_tasks_project on tasks(project_id);
create index if not exists idx_subtasks_task on subtasks(task_id);
create index if not exists idx_members_user on project_members(user_id);
`;

export function getDb(): DatabaseSync {
  if (globals.__matesJiraDb) return globals.__matesJiraDb;
  const file = getSqlitePath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("pragma journal_mode = WAL");
  db.exec("pragma foreign_keys = ON");
  db.exec(SCHEMA);
  globals.__matesJiraDb = db;
  return db;
}

export function closeDb(): void {
  try {
    globals.__matesJiraDb?.close();
  } catch {
    // already closed
  }
  globals.__matesJiraDb = undefined;
}

/** Run `fn` inside a transaction (rolls back on throw). */
export function tx<T>(fn: () => T): T {
  const db = getDb();
  db.exec("begin immediate");
  try {
    const out = fn();
    db.exec("commit");
    return out;
  } catch (err) {
    db.exec("rollback");
    throw err;
  }
}

// ── Typed query helpers (node:sqlite returns plain objects) ────────────────

type SqlParam = string | number | bigint | null | Uint8Array;

export function all<T = Record<string, unknown>>(sql: string, ...params: SqlParam[]): T[] {
  return getDb().prepare(sql).all(...params) as T[];
}

export function get<T = Record<string, unknown>>(sql: string, ...params: SqlParam[]): T | undefined {
  return getDb().prepare(sql).get(...params) as T | undefined;
}

export function run(sql: string, ...params: SqlParam[]): { changes: number; lastId: number } {
  const r = getDb().prepare(sql).run(...params);
  return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid) };
}
