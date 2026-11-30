import { atom, effect, html, nothing, useUtils } from "mates";
import { Button, Checkbox, Confirm, InputField, NativeSelect, Textarea } from "mates-ui";
import { listUsers } from "../../server/api/auth.js";
import { deleteProject, getProject, updateProject } from "../../server/api/projects.js";
import type { Project, PublicUser, UserRef } from "../../shared/types.js";
import { ProjectTile, UserAvatar } from "../Components/bits.js";
import { emitChanged, fetchMe, personLabeler, showError, showSuccess } from "../state.js";

export const ProjectSettings = () => {
  const { navigateTo, paramsAtom } = useUtils();
  const project = atom<Project | null>(null);
  const me = atom<PublicUser | null>(null);
  const users = atom<UserRef[]>([]);
  const name = atom("");
  const description = atom("");
  const lead = atom(0);
  const members = atom<number[]>([]);
  const busy = atom(false);
  const notFound = atom(false);

  effect(() => {
    const id = Number(paramsAtom().id);
    if (!id) return;
    void (async () => {
      try {
        const [p, all, u] = await Promise.all([getProject({ id }), listUsers(), fetchMe()]);
        project.set(p);
        users.set(all);
        me.set(u);
        name.set(p.name);
        description.set(p.description);
        lead.set(p.lead?.id ?? 0);
        members.set(p.members.map((m) => m.id));
      } catch {
        notFound.set(true);
      }
    })();
  });

  const canEdit = () => {
    const p = project();
    const u = me();
    return Boolean(p && u && (u.role === "admin" || p.lead?.id === u.id));
  };

  const toggle = (id: number, on: boolean) =>
    members.set(on ? [...new Set([...members(), id])] : members().filter((m) => m !== id));

  const save = async (e?: Event) => {
    e?.preventDefault();
    const p = project.val;
    if (!p) return;
    busy.set(true);
    try {
      const next = await updateProject({
        id: p.id,
        name: name(),
        description: description(),
        leadId: lead() || undefined,
        memberIds: members(),
      });
      project.set(next);
      members.set(next.members.map((m) => m.id));
      emitChanged({ projectId: p.id, what: "project" });
      showSuccess("Project saved");
    } catch (err) {
      showError(err);
    } finally {
      busy.set(false);
    }
  };

  const remove = async () => {
    const p = project.val;
    if (!p) return;
    const ok = await Confirm(`${p.name} and all of its tasks will be permanently deleted.`, {
      type: "danger",
      title: "Delete this project?",
      yesLabel: "Delete project",
    });
    if (!ok) return;
    try {
      await deleteProject({ id: p.id });
      emitChanged({ projectId: p.id, what: "project" });
      showSuccess("Project deleted");
      navigateTo("/projects");
    } catch (err) {
      showError(err);
    }
  };

  return () => {
    if (notFound()) {
      return html`<div class="page page--center"><div class="empty"><h2>Project not found</h2></div></div>`;
    }
    const p = project();
    if (!p) return html`<div class="page"><div class="skeleton skeleton--board"></div></div>`;
    const editable = canEdit();
    const everyone = users();
    const leadItems = everyone.map((u) => u.id);

    return html`
      <div class="page page--narrow">
        <nav class="crumbs">
          <a href="/projects" @click=${(e: Event) => (e.preventDefault(), navigateTo("/projects"))}>Projects</a>
          <span>/</span>
          <a href="/projects/${p.id}" @click=${(e: Event) => (e.preventDefault(), navigateTo(`/projects/${p.id}`))}>${p.name}</a>
          <span>/</span><span>Settings</span>
        </nav>

        <header class="page__head">
          <div class="page__title">
            ${ProjectTile(p.key, "lg")}
            <div><h1>Project settings</h1><p class="muted">Key ${p.key} cannot be changed.</p></div>
          </div>
        </header>

        ${editable ? nothing : html`<p class="notice">Only the project lead or an admin can change these settings.</p>`}

        <form class="panel form" @submit=${save}>
          ${InputField({ label: "Name", value: name, disabled: !editable })}
          ${Textarea({ label: "Description", value: description, rows: 3, disabled: !editable })}
          ${NativeSelect({
            label: "Project lead",
            items: leadItems,
            value: lead(),
            onChange: (_e, v) => lead.set(Number(v)),
            disabled: !editable,
            formatLabel: personLabeler(everyone, "No lead"),
          })}

          <div class="field">
            <span class="field__label">Members (can be assigned tasks)</span>
            <div class="people">
              ${everyone.map(
                (u) => html`
                  <label class="person">
                    ${Checkbox({
                      checked: u.id === lead() || members().includes(u.id),
                      disabled: !editable || u.id === lead(),
                      onChange: (_e, on) => toggle(u.id, on),
                    })}
                    ${UserAvatar(u, "xs")}
                    <span>${u.name}${u.id === lead() ? " (lead)" : ""}</span>
                  </label>
                `,
              )}
            </div>
          </div>

          <div class="form__actions">
            ${Button("Save changes", { type: "submit", variant: "filled", shape: "md", loading: busy(), disabled: !editable || busy() })}
            ${Button("Cancel", { variant: "ghost", shape: "md", onClick: () => navigateTo(`/projects/${p.id}`) })}
          </div>
        </form>

        ${editable
          ? html`
              <section class="panel danger">
                <div>
                  <h3>Delete project</h3>
                  <p class="muted">Removes the project, its tasks and subtasks. This cannot be undone.</p>
                </div>
                ${Button("Delete project", { variant: "danger", shape: "md", onClick: () => void remove() })}
              </section>
            `
          : nothing}
      </div>
    `;
  };
};
