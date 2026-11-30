/**
 * server/main.ts — Mates Jira boot code.
 *
 * Config-driven features live in mates.config.ts. Here: auth, roles, sockets,
 * health, and the two REST routes that touch the local file system
 * (avatar upload + serving). Files are stored in <data dir>/uploads.
 */
import fs from "node:fs";
import path from "node:path";
import {
  configureSocketServer,
  onFrameworkReset,
  parseUpload,
  rest,
  useApiDocs,
  useAuth,
  useHealthCheck,
  useRoles,
  useSockets,
} from "mates-fullstack";
import { closeDb, get, getDataDir, run } from "./db/db.js";
import { currentUserId } from "./guards.js";
import "./socket/live.js";

const APP_ORIGIN = process.env.APP_ORIGIN ?? "http://localhost:3070";
const uploadDir = () => path.join(getDataDir(), "uploads");

onFrameworkReset(() => closeDb());

useAuth();
useRoles(async () => []);
useHealthCheck(async () => {
  get("select 1 as ok");
  return { sqlite: "ok" };
});
useApiDocs();
useSockets();
configureSocketServer({
  allowedOrigins: [APP_ORIGIN],
  rateLimit: { max: 120, windowMs: 60_000 },
});

const IMAGE_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};
const EXT_MIME: Record<string, string> = Object.fromEntries(
  Object.entries(IMAGE_EXT).map(([mime, ext]) => [ext, mime]),
);

/** Only our own generated names are ever read back from disk. */
const SAFE_NAME = /^[a-f0-9-]{36}\.(png|jpg|webp|gif)$/;

rest.post("/rest/avatar", async (c) => {
  const userId = currentUserId();
  if (!userId) return c.json({ error: "Sign in required" }, 401);

  const { files } = await parseUpload(c.rawReq, { maxSize: 4 * 1024 * 1024, requiredFiles: ["file"] });
  const file = files.file;
  if (!file) return c.json({ error: "No file uploaded" }, 400);
  const ext = IMAGE_EXT[file.type];
  if (!ext) return c.json({ error: "Only png, jpg, webp and gif images are accepted" }, 415);

  const name = `${crypto.randomUUID()}.${ext}`;
  fs.mkdirSync(uploadDir(), { recursive: true });
  fs.writeFileSync(path.join(uploadDir(), name), Buffer.from(await file.arrayBuffer()));

  // Replace (and delete) the previous avatar.
  const previous = get<{ avatar: string | null }>("select avatar from users where id = ?", userId)?.avatar;
  run("update users set avatar = ? where id = ?", name, userId);
  if (previous && SAFE_NAME.test(previous)) fs.rmSync(path.join(uploadDir(), previous), { force: true });

  return c.json({ avatar: name });
});

rest.get("/rest/files/:name", (c) => {
  const name = c.req.param("name") ?? "";
  if (!SAFE_NAME.test(name)) return c.text("Not found", 404);
  const file = path.join(uploadDir(), name);
  if (!fs.existsSync(file)) return c.text("Not found", 404);
  return new Response(fs.readFileSync(file), {
    headers: {
      "content-type": EXT_MIME[name.split(".").pop() ?? ""] ?? "application/octet-stream",
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
});

rest.get("/health", (c) => c.json({ ok: true, app: "mates-jira" }));
