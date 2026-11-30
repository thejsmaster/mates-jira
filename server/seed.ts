/**
 * Demo data, created once when the very first account registers so the board
 * is not empty and assigning work to teammates can be tried straight away.
 * Teammate password: password123
 */
import { hashPassword } from "mates-fullstack";
import { get, run, tx } from "./db/db.js";
import type { Priority, Status } from "../shared/types.js";

const TEAMMATES = [
  { email: "ada@example.com", name: "Ada Lovelace" },
  { email: "grace@example.com", name: "Grace Hopper" },
  { email: "alan@example.com", name: "Alan Turing" },
];

type SeedTask = {
  title: string;
  description: string;
  status: Status;
  priority: Priority;
  assignee: number; // index into [owner, ...TEAMMATES]
  dueInDays: number | null;
  subtasks: [title: string, status: Status, assignee: number | null][];
};

const TASKS: SeedTask[] = [
  {
    title: "Design the landing page",
    description: "Hero, feature grid and pricing section. Keep it light and fast.",
    status: "in_progress",
    priority: "high",
    assignee: 1,
    dueInDays: 3,
    subtasks: [
      ["Wireframes", "done", 1],
      ["Pick the colour palette", "done", 1],
      ["Hero illustration", "in_progress", 1],
      ["Pricing table", "todo", 2],
    ],
  },
  {
    title: "Set up CI pipeline",
    description: "Run type checks and tests on every pull request.",
    status: "todo",
    priority: "medium",
    assignee: 3,
    dueInDays: 7,
    subtasks: [
      ["Add the type check job", "todo", 3],
      ["Add the test job", "todo", 3],
    ],
  },
  {
    title: "Write the launch announcement",
    description: "A short post for the blog and the newsletter.",
    status: "todo",
    priority: "low",
    assignee: 2,
    dueInDays: 10,
    subtasks: [],
  },
  {
    title: "Fix the signup form validation",
    description: "The email field accepts addresses without a domain.",
    status: "done",
    priority: "high",
    assignee: 0,
    dueInDays: null,
    subtasks: [
      ["Reproduce the bug", "done", 0],
      ["Ship the fix", "done", 0],
    ],
  },
  {
    title: "Prepare onboarding checklist",
    description: "What a new teammate should do on day one.",
    status: "in_progress",
    priority: "medium",
    assignee: 2,
    dueInDays: 5,
    subtasks: [
      ["Accounts and access", "done", 2],
      ["Team introductions", "todo", 2],
      ["First small task", "todo", 1],
    ],
  },
];

function dayOffset(days: number | null): string | null {
  if (days === null) return null;
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export async function seedDemoData(ownerId: number): Promise<void> {
  if (get("select 1 as ok from projects limit 1")) return;

  const hash = await hashPassword("password123");
  tx(() => {
    const people = [ownerId];
    for (const t of TEAMMATES) {
      const existing = get<{ id: number }>("select id from users where email = ?", t.email);
      people.push(
        existing?.id ??
          run("insert into users (email, name, password_hash, role) values (?, ?, ?, 'member')", t.email, t.name, hash)
            .lastId,
      );
    }

    const projectId = run(
      "insert into projects (key, name, description, lead_id) values (?, ?, ?, ?)",
      "MATE",
      "Mates Launch",
      "Everything we need to ship the first public release.",
      ownerId,
    ).lastId;
    for (const id of people) {
      run("insert into project_members (project_id, user_id) values (?, ?)", projectId, id);
    }

    TASKS.forEach((t, i) => {
      const taskId = run(
        `insert into tasks (project_id, number, title, description, status, priority, assignee_id, reporter_id, due_date)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        projectId,
        i + 1,
        t.title,
        t.description,
        t.status,
        t.priority,
        people[t.assignee]!,
        ownerId,
        dayOffset(t.dueInDays),
      ).lastId;
      for (const [title, status, assignee] of t.subtasks) {
        run(
          "insert into subtasks (task_id, title, status, assignee_id) values (?, ?, ?, ?)",
          taskId,
          title,
          status,
          assignee === null ? null : people[assignee]!,
        );
      }
    });
    run("update projects set task_counter = ? where id = ?", TASKS.length, projectId);
  });
}
