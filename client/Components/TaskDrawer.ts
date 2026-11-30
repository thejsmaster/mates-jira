import { atom, html, nothing, onMount } from "mates";
import type { Props } from "mates";
import { Button, Checkbox, Confirm, Drawer, InputField, NativeSelect, Textarea } from "mates-ui";
import { DeleteIcon } from "mates-icons/delete";
import { CloseIcon } from "mates-icons/close";
import {
  createSubtask,
  deleteSubtask,
  deleteTask,
  getTask,
  updateSubtask,
  updateTask,
} from "../../server/api/tasks.js";
import { PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL } from "../constants.js";
import type { Priority, Status, Task, UserRef } from "../../shared/types.js";
import {
  dueState,
  emitChanged,
  formatDue,
  listenChanged,
  personItems,
  personLabeler,
  showError,
  showSuccess,
} from "../state.js";
import { PriorityIcon, ProgressBar, ProjectTile, StatusLozenge, UserAvatar } from "./bits.js";

type TaskDrawerProps = {
  taskId: number;
  members: UserRef[];
  projectKey: string;
  onClose: () => void;
};

const fmtStamp = (s: string) => {
  const d = new Date(s.replace(" ", "T") + "Z");
  return Number.isNaN(d.getTime()) ? s : d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
};

export const TaskDrawer = (propsFn: Props<TaskDrawerProps>) => {
  const open = atom(true);
  const task = atom<Task | null>(null);
  const titleDraft = atom("");
  const descDraft = atom("");
  const newSubtask = atom("");
  const missing = atom(false);

  /** Adopt server data, keeping text the user is still typing. */
  const adopt = (next: Task) => {
    const prev = task.val;
    if (!prev || titleDraft.val === prev.title) titleDraft.set(next.title);
    if (!prev || descDraft.val === prev.description) descDraft.set(next.description);
    task.set(next);
  };

  const reload = async () => {
    try {
      adopt(await getTask({ id: propsFn().taskId }));
    } catch {
      missing.set(true);
    }
  };

  const close = () => {
    open.set(false);
    propsFn().onClose();
  };

  onMount(() => {
    void reload();
    return listenChanged((d) => {
      if (d.id === undefined || d.id === propsFn().taskId || d.what === "project") void reload();
    });
  });

  /** Run a mutation that returns the updated task. */
  const apply = async (work: Promise<Task>) => {
    try {
      const next = await work;
      adopt(next);
      emitChanged({ projectId: next.projectId, what: "task", id: next.id });
    } catch (err) {
      showError(err);
      void reload();
    }
  };

  const patch = (changes: Omit<Parameters<typeof updateTask>[0], "id">) =>
    apply(updateTask({ id: propsFn().taskId, ...changes }));

  const saveTitle = (value: string) => {
    const t = task.val;
    const next = value.trim();
    if (!t || next === t.title) return;
    if (!next) return void titleDraft.set(t.title);
    void patch({ title: next });
  };

  const saveDescription = (value: string) => {
    const t = task.val;
    if (t && value.trim() !== t.description) void patch({ description: value });
  };

  const addSubtask = async (e: Event) => {
    e.preventDefault();
    const title = newSubtask().trim();
    if (!title) return;
    newSubtask.set("");
    await apply(createSubtask({ taskId: propsFn().taskId, title }));
  };

  const removeTask = async () => {
    const t = task.val;
    if (!t) return;
    const ok = await Confirm(`${t.key} and its ${t.subtasks.length} subtask(s) will be permanently deleted.`, {
      type: "danger",
      title: "Delete this task?",
      yesLabel: "Delete",
    });
    if (!ok) return;
    try {
      await deleteTask({ id: t.id });
      emitChanged({ projectId: t.projectId, what: "task", id: t.id });
      showSuccess(`${t.key} deleted`);
      close();
    } catch (err) {
      showError(err);
    }
  };

  const subtaskRow = (s: Task["subtasks"][number], members: UserRef[]) => html`
    <li class="sub ${s.status === "done" ? "sub--done" : ""}">
      ${Checkbox({
        checked: s.status === "done",
        onChange: (_e, on) => void apply(updateSubtask({ id: s.id, status: on ? "done" : "todo" })),
      })}
      <span class="sub__title">${s.title}</span>
      <span class="sub__assignee">
        ${UserAvatar(s.assignee, "xs")}
        ${NativeSelect({
          items: personItems(members),
          value: s.assignee?.id ?? 0,
          size: "sm",
          formatLabel: personLabeler(members),
          onChange: (_e, v) => void apply(updateSubtask({ id: s.id, assigneeId: Number(v) || null })),
          classes: "j-select--mini",
        })}
      </span>
      <button
        type="button"
        class="icon-btn icon-btn--danger"
        title="Delete subtask"
        @click=${() => void apply(deleteSubtask({ id: s.id }))}
      >
        ${CloseIcon({ size: 16 })}
      </button>
    </li>
  `;

  const body = () => {
    const t = task();
    const { members } = propsFn();
    if (missing()) {
      return html`<div class="empty"><h2>Task not found</h2><p>It may have been deleted.</p></div>`;
    }
    if (!t) return html`<div class="drawer-loading">Loading…</div>`;

    const doneCount = t.subtasks.filter((s) => s.status === "done").length;
    const due = dueState(t);

    return html`
      <div class="task">
        <div class="task__main">
          ${InputField({
            value: titleDraft,
            classes: "task__title",
            variant: "filled",
            onChange: (_e, v) => saveTitle(v),
            attr: { "aria-label": "Task title" },
          })}

          <section class="task__section">
            <h3>Description</h3>
            ${Textarea({
              value: descDraft,
              rows: 4,
              autoResize: true,
              placeholder: "Add a description…",
              onChange: (_e, v) => saveDescription(v),
            })}
          </section>

          <section class="task__section">
            <div class="task__section-head">
              <h3>Subtasks</h3>
              <span class="muted">${t.subtasks.length ? `${doneCount} of ${t.subtasks.length} done` : "None yet"}</span>
            </div>
            ${t.subtasks.length ? ProgressBar(t.progress, { label: true, size: "md" }) : nothing}
            <ul class="sublist">
              ${t.subtasks.map((s) => subtaskRow(s, members))}
            </ul>
            <form class="subadd" @submit=${addSubtask}>
              ${InputField({
                value: newSubtask,
                placeholder: "Add a subtask and press Enter",
                size: "sm",
                autocomplete: "off",
              })}
              ${Button("Add", { type: "submit", variant: "tonal", shape: "md", size: "sm" })}
            </form>
          </section>
        </div>

        <aside class="task__side">
          <div class="details">
            <h3>Details</h3>
            <div class="details__row">
              <span>Status</span>
              ${NativeSelect({
                items: STATUSES,
                value: t.status,
                size: "sm",
                formatLabel: (s) => STATUS_LABEL[s as Status],
                onChange: (_e, v) => void patch({ status: v as Status }),
              })}
            </div>
            <div class="details__row">
              <span>Priority</span>
              <div class="inline">
                ${PriorityIcon(t.priority)}
                ${NativeSelect({
                  items: PRIORITIES,
                  value: t.priority,
                  size: "sm",
                  formatLabel: (p) => PRIORITY_LABEL[p as Priority],
                  onChange: (_e, v) => void patch({ priority: v as Priority }),
                })}
              </div>
            </div>
            <div class="details__row">
              <span>Assignee</span>
              <div class="inline">
                ${UserAvatar(t.assignee, "xs")}
                ${NativeSelect({
                  items: personItems(members),
                  value: t.assignee?.id ?? 0,
                  size: "sm",
                  formatLabel: personLabeler(members),
                  onChange: (_e, v) => void patch({ assigneeId: Number(v) || null }),
                })}
              </div>
            </div>
            <div class="details__row">
              <span>Due date</span>
              <div class="inline">
                <input
                  class="j-date j-date--sm ${due === "overdue" ? "j-date--overdue" : ""}"
                  type="date"
                  .value=${t.dueDate ?? ""}
                  @change=${(e: Event) => void patch({ dueDate: (e.target as HTMLInputElement).value || null })}
                />
              </div>
            </div>
            <div class="details__row">
              <span>Reporter</span>
              <div class="inline">${UserAvatar(t.reporter, "xs")}<span>${t.reporter?.name ?? "Unknown"}</span></div>
            </div>
          </div>
          <p class="muted task__stamp">
            Created ${fmtStamp(t.createdAt)}<br />Updated ${fmtStamp(t.updatedAt)}
            ${t.dueDate ? html`<br />Due ${formatDue(t.dueDate)}` : nothing}
          </p>
          ${Button("Delete task", {
            variant: "ghost",
            shape: "md",
            size: "sm",
            icon: DeleteIcon({ size: 18 }),
            classes: "btn-danger-text",
            onClick: () => void removeTask(),
          })}
        </aside>
      </div>
    `;
  };

  return () => {
    const t = task();
    return Drawer({
      openAtom: open,
      side: "right",
      width: "min(60rem, 100vw)",
      title: t ? t.key : propsFn().projectKey,
      showClose: true,
      onClose: () => propsFn().onClose(),
      classes: "task-drawer",
      body: html`
        ${t
          ? html`<div class="task__crumb">${ProjectTile(propsFn().projectKey, "sm")} ${StatusLozenge(t.status)}</div>`
          : nothing}
        ${body()}
      `,
    });
  };
};
