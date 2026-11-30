/**
 * server/socket/live.ts — one socket route, /socket/live.
 *
 * useAuth() verifies the access-token cookie on upgrade. Each connection joins
 * a private room; server/realtime.ts publishes "changed" events to it.
 */
import { onConnect, onDisconnect } from "mates-fullstack";
import { userRoom } from "../realtime.js";

const PATH = "/socket/live";

onConnect(PATH, (ctx) => {
  const userId = Number(ctx.auth?.userId);
  if (!Number.isFinite(userId) || userId <= 0) return;
  ctx.join(userRoom(userId));
  ctx.send("ready", { userId });
});

onDisconnect(PATH, (ctx) => {
  const userId = Number(ctx.auth?.userId);
  if (Number.isFinite(userId) && userId > 0) ctx.leave(userRoom(userId));
});
