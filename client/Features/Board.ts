import { atom, effect, html, nothing, onMount, useUtils, x } from "mates";
import { Button, NativeSelect, SearchField } from "mates-ui";
import { AddIcon } from "mates-icons/add";
import { CalendarTodayIcon } from "mates-icons/calendar_today";
import { SettingsIcon } from "mates-icons/settings";
import { ViewKanbanIcon } from "mates-icons/view_kanban";
import { ViewListIcon } from "mates-icons/view_list";
import { getProject } from "../../server/api/projects.js";
import { listTasks, updateTask } from "../../server/api/tasks.js";
import { STATUSES, STATUS_LABEL } from "../constants.js";
import type { Project, Status, Task, UserRef } from "../../shared/types.js";
import {
  AvatarStack,
  PriorityIcon,
  ProgressBar,
  ProjectProgressBar,
  ProjectTile,
  StatusLozenge,
  UserAvatar,
} from "../Components/bits.js";
import { NewTaskDialog } from "../Components/NewTaskDialog.js";
import { TaskDrawer } from "../Components/TaskDrawer.js";
import {
  dueState,
  emitChanged,
  formatDue,
  listenChanged,
  personItems,
  personLabeler,
  showError,
} from "../state.js";

const ALL = -1;

export const Board = () => {
  const { navigateTo, paramsAtom, qsAtom } = useUtils();
  const project = atom<Project | null>(null);
  const tasks = atom<Task[]>([]);
  const notFound = atom(false);
  const loaded = atom(false);

  const search = atom("");
  const assigneeFilter = atom<number>(ALL);
  const newTaskOpen = atom(false);
  const newTaskStatus = atom<Status>("todo");
  const dragId = atom<number | null>(null);
  const overColumn = atom<Status | null>(null);

  const projectId = () => Number(paramsAtom().id);
  const view = () => (qsAtom().view === "list" ? "list" : "board");
  const openTaskId = () => Number(qsAtom().task) || 0;

  const url = (opts: { view?: "board" | "list"; task?: number | null } = {}) => {
    const v = opts.view ?? view();
    const task = opts.task === undefined ? openTaskId() : opts.task;
    const qs = [v === "list" ? "view=list" : "", task ? `task=${task}` : ""].filter(Boolean).join("&");
    return `/projects/${projectId()}${qs ? `?${qs}` : ""}`;
  };

  const load = async (id: number) => {
    try {
      const [p, t] = await Promise.all([getProject({ id }), listTasks({ projectId: id })]);
      if (id !== Number(paramsAtom.val.id)) return;
      project.set(p);
      tasks.set(t);
      notFound.set(false);
    } catch (err) {
      if (!project.val) notFound.set(true);
      else showError(err);
    } finally {
      loaded.set(true);
    }
  };

  // Reload whenever the route param changes (the same component can be reused
  // between /projects/1 and /projects/2).
  effect(() => {
    const id = Number(paramsAtom().id);
    if (!id) return;
    project.set(null);
    tasks.set([]);
    loaded.set(false);
    void load(id);
  });

  onMount(() =>
    listenChanged((d) => {
      const id = projectId();
      if (id && (d.projectId === undefined || d.projectId === id)) void load(id);
    }),
  );

  // ── Derived data ───────────────────────────────────────────────────────

  const members = (): UserRef[] => project()?.members ?? [];

  const visibleTasks = () => {
    const q = search().trim().toLowerCase();
    const who = assigneeFilter();
    return tasks().filter((t) => {
      if (who === 0 && t.assignee) return false;
      if (who > 0 && t.assignee?.id !== who) return false;
      return !q || t.title.toLowerCase().includes(q) || t.key.toLowerCase().includes(q);
    });
  };

  // ── Actions ────────────────────────────────────────────────────────────

  const openTask = (t: Task) => navigateTo(url({ task: t.id }));

  const moveTask = async (id: number, status: Status) => {
    const current = tasks.val.find((t) => t.id === id);
    if (!current || current.status === status) return;
    // Optimistic: the card jumps right away, the server confirms (or we reload).
    tasks.set(tasks.val.map((t) => (t.id === id ? { ...t, status } : t)));
    try {
      await updateTask({ id, status });
      emitChanged({ projectId: current.projectId, what: "task", id });
    } catch (err) {
      showError(err);
      void load(projectId());
    }
  };

  const createIn = (status: Status) => {
    newTaskStatus.set(status);
    newTaskOpen.set(true);
  };

  // ── Views ──────────────────────────────────────────────────────────────

  const card = (t: Task) => {
    const done = t.subtasks.filter((s) => s.status === "done").length;
    const due = dueState(t);
    return html`
      <article
        class="tcard ${dragId() === t.id ? "tcard--drag" : ""}"
        draggable="true"
        tabindex="0"
        @dragstart=${(e: DragEvent) => {
          dragId.set(t.id);
          e.dataTransfer?.setData("text/plain", String(t.id));
          if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
        }}
        @dragend=${() => (dragId.set(null), overColumn.set(null))}
        @click=${() => openTask(t)}
        @keydown=${(e: KeyboardEvent) => e.key === "Enter" && openTask(t)}
      >
        <p class="tcard__title">${t.title}</p>
        ${t.subtasks.length
          ? html`<div class="tcard__progress">${ProgressBar(t.progress)}<span>${done}/${t.subtasks.length}</span></div>`
          : nothing}
        <footer class="tcard__foot">
          <span class="tcard__meta">
            ${PriorityIcon(t.priority)}
            <span class="tcard__key">${t.key}</span>
            ${t.dueDate
              ? html`<span class="due due--${due}">${CalendarTodayIcon({ size: 13 })}${formatDue(t.dueDate)}</span>`
              : nothing}
          </span>
          ${UserAvatar(t.assignee, "xs")}
        </footer>
      </article>
    `;
  };

  const column = (status: Status) => {
    const items = visibleTasks().filter((t) => t.status === status);
    return html`
      <section
        class="col ${overColumn() === status ? "col--over" : ""}"
        @dragover=${(e: DragEvent) => {
          e.preventDefault();
          if (overColumn.val !== status) overColumn.set(status);
        }}
        @drop=${(e: DragEvent) => {
          e.preventDefault();
          const id = dragId.val ?? Number(e.dataTransfer?.getData("text/plain"));
          dragId.set(null);
          overColumn.set(null);
          if (id) void moveTask(id, status);
        }}
      >
        <header class="col__head">
          <span class="col__title">${STATUS_LABEL[status]}</span>
          <span class="col__count">${items.length}</span>
        </header>
        <div class="col__list">
          ${items.map(card)}
          ${items.length === 0 ? html`<p class="col__empty">Drop tasks here</p>` : nothing}
        </div>
        <button type="button" class="col__add" @click=${() => createIn(status)}>
          ${AddIcon({ size: 18 })} Create task
        </button>
      </section>
    `;
  };

  const listView = () => {
    const rows = visibleTasks();
    if (rows.length === 0) return html`<div class="empty empty--inline"><p>No tasks match your filters.</p></div>`;
    return html`
      <div class="table-wrap">
        <table class="ttable">
          <thead>
            <tr>
              <th>Key</th><th>Summary</th><th>Status</th><th>Priority</th><th>Assignee</th><th>Due</th><th>Progress</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(
              (t) => html`
                <tr @click=${() => openTask(t)}>
                  <td class="ttable__key">${t.key}</td>
                  <td class="ttable__title">${t.title}</td>
                  <td>${StatusLozenge(t.status)}</td>
                  <td>${PriorityIcon(t.priority)}</td>
                  <td>
                    <span class="inline">${UserAvatar(t.assignee, "xs")}<span>${t.assignee?.name ?? "Unassigned"}</span></span>
                  </td>
                  <td><span class="due due--${dueState(t)}">${formatDue(t.dueDate)}</span></td>
                  <td class="ttable__progress">${t.subtasks.length ? ProgressBar(t.progress, { label: true }) : html`<span class="muted">-</span>`}</td>
                </tr>
              `,
            )}
          </tbody>
        </table>
      </div>
    `;
  };

  return () => {
    if (notFound()) {
      return html`
        <div class="page page--center">
          <div class="empty">
            <h2>Project not found</h2>
            <p>It may have been deleted, or you are not a member.</p>
            ${Button("All projects", { variant: "filled", shape: "md", onClick: () => navigateTo("/projects") })}
          </div>
        </div>
      `;
    }

    const p = project();
    if (!p) return html`<div class="page"><div class="skeleton skeleton--title"></div><div class="skeleton skeleton--board"></div></div>`;

    const taskId = openTaskId();
    const v = view();

    return html`
      <div class="page page--board">
        <nav class="crumbs">
          <a href="/projects" @click=${(e: Event) => (e.preventDefault(), navigateTo("/projects"))}>Projects</a>
          <span>/</span><span>${p.name}</span>
        </nav>

        <header class="page__head">
          <div class="page__title">
            ${ProjectTile(p.key, "lg")}
            <div>
              <h1>${p.name}</h1>
              <p class="muted">${p.description || `Key ${p.key}`}</p>
            </div>
          </div>
          <div class="page__actions">
            ${AvatarStack(p.members, 5)}
            ${Button("Settings", {
              variant: "ghost",
              shape: "md",
              icon: SettingsIcon({ size: 18 }),
              onClick: () => navigateTo(`/projects/${p.id}/settings`),
            })}
            ${Button("Create task", {
              variant: "filled",
              shape: "md",
              icon: AddIcon({ size: 18 }),
              onClick: () => createIn("todo"),
            })}
          </div>
        </header>

        <section class="summary">
          <div class="summary__pct"><strong>${p.progress.percent}%</strong><span>complete</span></div>
          <div class="summary__bar">
            ${ProjectProgressBar(p.progress)}
            <div class="summary__legend">
              <span><i class="dot dot--done"></i>${p.progress.done} done</span>
              <span><i class="dot dot--progress"></i>${p.progress.inProgress} in progress</span>
              <span><i class="dot dot--todo"></i>${p.progress.todo} to do</span>
            </div>
          </div>
        </section>

        <div class="toolbar">
          <div class="toolbar__filters">
            ${SearchField({ value: search, placeholder: "Search tasks", size: "sm", clearable: true, debounceMS: 120 })}
            ${NativeSelect({
              items: [ALL, ...personItems(members())],
              value: assigneeFilter(),
              onChange: (_e, v) => assigneeFilter.set(Number(v)),
              size: "sm",
              formatLabel: (i) => (i === ALL ? "All assignees" : personLabeler(members())(i)),
            })}
          </div>
          <div class="seg" role="tablist">
            <button
              type="button"
              role="tab"
              class="seg__btn ${v === "board" ? "seg__btn--on" : ""}"
              @click=${() => navigateTo(url({ view: "board" }))}
            >${ViewKanbanIcon({ size: 18 })} Board</button>
            <button
              type="button"
              role="tab"
              class="seg__btn ${v === "list" ? "seg__btn--on" : ""}"
              @click=${() => navigateTo(url({ view: "list" }))}
            >${ViewListIcon({ size: 18 })} List</button>
          </div>
        </div>

        ${v === "board" ? html`<div class="board">${STATUSES.map(column)}</div>` : listView()}
      </div>

      ${taskId
        ? x(TaskDrawer, {
            taskId,
            members: members(),
            projectKey: p.key,
            onClose: () => navigateTo(url({ task: null })),
          })
        : nothing}
      ${x(NewTaskDialog, {
        open: newTaskOpen,
        projectId: p.id,
        members: members(),
        status: newTaskStatus(),
        assigneeId: assigneeFilter() > 0 ? assigneeFilter() : 0,
        onCreated: (t: Task) => navigateTo(url({ task: t.id })),
      })}
    `;
  };
};
