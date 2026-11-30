import { atom, effect, html, nothing } from "mates";
import type { AtomType, Props } from "mates";
import { Button, Dialog, InputField, NativeSelect, Textarea } from "mates-ui";
import { createTask } from "../../server/api/tasks.js";
import { PRIORITIES, PRIORITY_LABEL, STATUSES, STATUS_LABEL } from "../constants.js";
import type { Priority, Status, Task, UserRef } from "../../shared/types.js";
import { emitChanged, errorMessage, personItems, personLabeler, showSuccess } from "../state.js";

type NewTaskProps = {
  open: AtomType<boolean>;
  projectId: number;
  members: UserRef[];
  /** Column the dialog was opened from. */
  status: Status;
  /** Assignee preselected from the board filter. */
  assigneeId: number;
  onCreated?: (task: Task) => void;
};

export const NewTaskDialog = (propsFn: Props<NewTaskProps>) => {
  const title = atom("");
  const description = atom("");
  const status = atom<Status>("todo");
  const priority = atom<Priority>("medium");
  const assignee = atom(0);
  const dueDate = atom("");
  const busy = atom(false);
  const error = atom("");

  effect(() => {
    if (!propsFn().open()) return;
    title.set("");
    description.set("");
    status.set(propsFn().status);
    priority.set("medium");
    assignee.set(propsFn().assigneeId > 0 ? propsFn().assigneeId : 0);
    dueDate.set("");
    error.set("");
  });

  const close = () => propsFn().open.set(false);

  const submit = async () => {
    busy.set(true);
    error.set("");
    try {
      const task = await createTask({
        projectId: propsFn().projectId,
        title: title(),
        description: description(),
        status: status(),
        priority: priority(),
        assigneeId: assignee() || null,
        dueDate: dueDate() || null,
      });
      emitChanged({ projectId: task.projectId, what: "task", id: task.id });
      showSuccess(`${task.key} created`);
      propsFn().onCreated?.(task);
      close();
    } catch (err) {
      error.set(errorMessage(err));
    } finally {
      busy.set(false);
    }
  };

  return () => {
    const { members } = propsFn();
    return Dialog({
      openAtom: propsFn().open,
      title: "Create task",
      closeButton: true,
      width: "36rem",
      body: html`
        <form class="form" @submit=${(e: Event) => (e.preventDefault(), void submit())}>
          ${InputField({ label: "Title", value: title, placeholder: "What needs to be done?", autocomplete: "off" })}
          ${Textarea({ label: "Description", value: description, rows: 4 })}
          <div class="form__row">
            ${NativeSelect({
              label: "Status",
              items: STATUSES,
              value: status(),
              onChange: (_e, v) => status.set(v as Status),
              formatLabel: (s) => STATUS_LABEL[s as Status],
            })}
            ${NativeSelect({
              label: "Priority",
              items: PRIORITIES,
              value: priority(),
              onChange: (_e, v) => priority.set(v as Priority),
              formatLabel: (p) => PRIORITY_LABEL[p as Priority],
            })}
          </div>
          <div class="form__row">
            ${NativeSelect({
              label: "Assignee",
              items: personItems(members),
              value: assignee(),
              onChange: (_e, v) => assignee.set(Number(v)),
              formatLabel: personLabeler(members),
            })}
            <label class="field">
              <span class="field__label">Due date</span>
              <input
                class="j-date"
                type="date"
                .value=${dueDate()}
                @input=${(e: Event) => dueDate.set((e.target as HTMLInputElement).value)}
              />
            </label>
          </div>
          ${error() ? html`<p class="form-error" role="alert">${error()}</p>` : nothing}
        </form>
      `,
      actions: [
        Button("Cancel", { variant: "ghost", shape: "md", onClick: close }),
        Button("Create task", { variant: "filled", shape: "md", loading: busy(), disabled: busy(), onClick: () => void submit() }),
      ],
    });
  };
};
