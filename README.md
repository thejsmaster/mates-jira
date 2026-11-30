# Mates Jira

**A Jira clone for testing the [mates](https://github.com/thejsmaster/mates) framework.**

It is a small Jira-style project tracker built with **mates**, **mates-ui** and **mates-fullstack**. No React, no Next.
It stores data in SQLite (`node:sqlite`) and avatars on the local file system. Both live in `data/`, which is gitignored.

## Features

- Register and sign in. The first user becomes the admin, and demo data is seeded for them.
- Projects with a name, a unique key (for example `MATE`), a description, a lead and members.
- Tasks with keys like `MATE-12`, a status (To Do / In Progress / Done), a priority, an assignee and a due date.
- Subtasks inside tasks, each with its own assignee. Task progress is done subtasks divided by total subtasks.
- Project progress summary, with a progress bar and counts per status.
- Board with drag and drop, a list view, and search and assignee filters.
- Task detail drawer, deep-linkable with `?task=ID`.
- Realtime refresh over WebSocket, so changes made by teammates show up without reloading.
- Light and dark themes, and avatar upload.

Out of scope on purpose: comments, sprints, custom workflows and notifications.

## Run

Requires Node 22.13 or newer (for `node:sqlite`).

```bash
npm install
cp .env.example .env     # then set AUTH_JWT_SECRET (npx mates-fullstack secret)
npm run dev              # http://localhost:3070
```

Production:

```bash
npm run prod       # build + start
```

Config lives in `.env` (see `.env.example`): `AUTH_JWT_SECRET`, `APP_ORIGIN`, `SQLITE_PATH` and `PORT`.
Change `AUTH_JWT_SECRET` before deploying.

## Demo accounts

Register any account first. The first one becomes the admin and seeds a "Mates Launch" project with three teammates.
Their passwords are all `password123`:

- `ada@example.com`
- `alan@example.com`
- `grace@example.com`

## Structure

```
client/               browser app (mates + mates-ui)
  app.ts              shell: auth gate, sidebar, theme, live socket
  Router/             routes
  Features/           Auth, Projects, Board, ProjectSettings, NotFound
  Components/         Sidebar, TaskDrawer, dialogs, shared bits
  state.ts            helpers shared by the client
  styles/app.css      Jira-inspired design tokens and styles
server/               mates-fullstack backend
  api/                RPC endpoints (auth, projects, tasks)
  db/db.ts            node:sqlite setup, schema and helpers
  guards.ts           access checks
  reads.ts            row to view-model mapping
  realtime.ts         publishes "changed" events to project members
  socket/live.ts      WebSocket route
  seed.ts             demo data
  main.ts             auth, roles, sockets, avatar upload and serving
shared/types.ts       types only (the dev server does not serve runtime code from shared/)
```

## Notes

- Permissions: any project member can create and edit tasks. Only the project lead or an admin can edit project settings or delete the project.
- `client/constants.ts` and `server/domain.ts` define the same status and priority lists. Keep them in sync.
- The seed password and the `.env` secret are for local development only.
