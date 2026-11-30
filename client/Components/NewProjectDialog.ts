import { atom, effect, html, nothing, useUtils } from "mates";
import type { AtomType, Props } from "mates";
import { Button, Checkbox, Dialog, InputField, Textarea } from "mates-ui";
import { listUsers } from "../../server/api/auth.js";
import { createProject } from "../../server/api/projects.js";
import type { PublicUser, UserRef } from "../../shared/types.js";
import { emitChanged, errorMessage, showError, showSuccess } from "../state.js";
import { UserAvatar } from "./bits.js";

type Props_ = { open: AtomType<boolean>; me: PublicUser };

/** "Mates Launch" → "ML", "Website" → "WEBS" */
function suggestKey(name: string): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  const key = words.length === 1 ? words[0]!.slice(0, 4) : words.map((w) => w[0]).join("").slice(0, 5);
  return /^[A-Z]/.test(key) ? key : `P${key}`.slice(0, 5);
}

export const NewProjectDialog = (propsFn: Props<Props_>) => {
  const { navigateTo } = useUtils();
  const name = atom("");
  const key = atom("");
  const description = atom("");
  const members = atom<number[]>([]);
  const users = atom<UserRef[]>([]);
  const keyTouched = atom(false);
  const busy = atom(false);
  const error = atom("");

  effect(() => {
    if (!propsFn().open()) return;
    name.set("");
    key.set("");
    description.set("");
    members.set([]);
    keyTouched.set(false);
    error.set("");
    void listUsers().then((list) => users.set(list)).catch(showError);
  });

  const toggle = (id: number, on: boolean) =>
    members.set(on ? [...new Set([...members(), id])] : members().filter((m) => m !== id));

  const close = () => propsFn().open.set(false);

  const submit = async () => {
    busy.set(true);
    error.set("");
    try {
      const project = await createProject({
        name: name(),
        key: key(),
        description: description(),
        memberIds: members(),
      });
      emitChanged({ projectId: project.id, what: "project" });
      showSuccess(`Project ${project.key} created`);
      close();
      navigateTo(`/projects/${project.id}`);
    } catch (err) {
      error.set(errorMessage(err));
    } finally {
      busy.set(false);
    }
  };

  return () => {
    const me = propsFn().me;
    return Dialog({
      openAtom: propsFn().open,
      title: "Create project",
      closeButton: true,
      width: "34rem",
      body: html`
        <form class="form" @submit=${(e: Event) => (e.preventDefault(), void submit())}>
          ${InputField({
            label: "Name",
            value: name,
            placeholder: "e.g. Website redesign",
            onInput: (_e, v) => {
              if (!keyTouched()) key.set(suggestKey(v));
            },
          })}
          ${InputField({
            label: "Key",
            value: key,
            helperText: "Prefix for task ids, e.g. WEB-12",
            maxLength: 6,
            onInput: (_e, v) => {
              keyTouched.set(true);
              const upper = v.toUpperCase();
              if (upper !== v) key.set(upper);
            },
          })}
          ${Textarea({ label: "Description", value: description, rows: 3 })}
          <div class="field">
            <span class="field__label">Members</span>
            <div class="people">
              ${users().map(
                (u) => html`
                  <label class="person">
                    ${Checkbox({
                      checked: u.id === me.id || members().includes(u.id),
                      disabled: u.id === me.id,
                      onChange: (_e, on) => toggle(u.id, on),
                    })}
                    ${UserAvatar(u, "xs")}
                    <span>${u.name}${u.id === me.id ? " (you, lead)" : ""}</span>
                  </label>
                `,
              )}
            </div>
          </div>
          ${error() ? html`<p class="form-error" role="alert">${error()}</p>` : nothing}
        </form>
      `,
      actions: [
        Button("Cancel", { variant: "ghost", shape: "md", onClick: close }),
        Button("Create project", { variant: "filled", shape: "md", loading: busy(), disabled: busy(), onClick: () => void submit() }),
      ],
    });
  };
};
