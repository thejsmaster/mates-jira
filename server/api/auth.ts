import {
  AuthError,
  ValidationError,
  checkAuth,
  getAuth,
  hashPassword,
  verifyPassword,
} from "mates-fullstack";
import { all, get, run } from "../db/db.js";
import { requireUserId } from "../guards.js";
import { toPublicUser, type UserRow } from "../reads.js";
import { seedDemoData } from "../seed.js";
import type { PublicUser, UserRef } from "../../shared/types.js";

type Credentials = { email: string; password: string };
type RegisterPayload = Credentials & { name: string };

async function startSession(user: UserRow) {
  await getAuth()!.login({
    userId: String(user.id),
    email: user.email,
    name: user.name,
    roles: [user.role],
  });
}

export async function register(payload: RegisterPayload): Promise<{ user: PublicUser }> {
  const email = payload.email?.trim().toLowerCase();
  const name = payload.name?.trim();
  const password = payload.password ?? "";

  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    throw new ValidationError("A valid email is required", { fields: { email: "Enter a valid email" } });
  }
  if (!name) {
    throw new ValidationError("Name is required", { fields: { name: "Enter your name" } });
  }
  if (password.length < 8) {
    throw new ValidationError("Password too short", { fields: { password: "Use at least 8 characters" } });
  }
  if (get("select 1 as ok from users where email = ?", email)) {
    throw new ValidationError("Email already registered", {
      fields: { email: "That email is taken, try logging in" },
    });
  }

  // The first account becomes the admin.
  const count = Number(get<{ n: number }>("select count(*) as n from users")?.n ?? 0);
  const role = count === 0 ? "admin" : "member";
  const { lastId } = run(
    "insert into users (email, name, password_hash, role) values (?, ?, ?, ?)",
    email,
    name,
    await hashPassword(password),
    role,
  );
  const user = get<UserRow>("select * from users where id = ?", lastId)!;
  if (count === 0) await seedDemoData(user.id);
  await startSession(user);
  return { user: toPublicUser(user) };
}

export async function login(payload: Credentials): Promise<{ user: PublicUser }> {
  const email = payload.email?.trim().toLowerCase() ?? "";
  const user = get<UserRow>("select * from users where email = ?", email);
  if (!user || !(await verifyPassword(payload.password ?? "", user.password_hash))) {
    throw new AuthError("Invalid email or password");
  }
  await startSession(user);
  return { user: toPublicUser(user) };
}

export async function logout(_payload = {}) {
  getAuth()?.logout();
  return { ok: true };
}

export async function whoami(_payload = {}): Promise<{ user: PublicUser | null }> {
  const auth = getAuth();
  if (!auth?.isAuthenticated || !auth.userId) return { user: null };
  const user = get<UserRow>("select * from users where id = ?", Number(auth.userId));
  // A stale cookie for a deleted user must not look signed in.
  return { user: user ? toPublicUser(user) : null };
}

export async function updateProfile(payload: { name: string }): Promise<{ user: PublicUser }> {
  const id = requireUserId();
  const name = payload.name?.trim();
  if (!name) throw new ValidationError("Name is required", { fields: { name: "Enter a name" } });
  run("update users set name = ? where id = ?", name, id);
  return { user: toPublicUser(get<UserRow>("select * from users where id = ?", id)!) };
}

/** Everyone who can be added to a project. */
export async function listUsers(_payload = {}): Promise<UserRef[]> {
  checkAuth();
  return all<UserRef>("select id, name, avatar from users order by name collate nocase");
}
