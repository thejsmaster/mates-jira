import { atom, html, onMount, useUtils } from "mates";
import { Button } from "mates-ui";
import { AddIcon } from "mates-icons/add";
import { listProjects } from "../../server/api/projects.js";
import type { Project } from "../../shared/types.js";
import { AvatarStack, ProgressBar, ProjectTile } from "../Components/bits.js";
import { listenChanged, openNewProject, showError } from "../state.js";

export const Projects = () => {
  const { navigateTo } = useUtils();
  const projects = atom<Project[]>([]);
  const loaded = atom(false);

  const load = async () => {
    try {
      projects.set(await listProjects());
    } catch (err) {
      showError(err);
    } finally {
      loaded.set(true);
    }
  };

  onMount(() => {
    void load();
    return listenChanged(() => void load());
  });

  const card = (p: Project) => html`
    <a
      class="pcard"
      href="/projects/${p.id}"
      @click=${(e: Event) => (e.preventDefault(), navigateTo(`/projects/${p.id}`))}
    >
      <div class="pcard__head">
        ${ProjectTile(p.key, "lg")}
        <div class="pcard__title">
          <strong>${p.name}</strong>
          <span class="muted">${p.key} · Lead: ${p.lead?.name ?? "none"}</span>
        </div>
      </div>
      <p class="pcard__desc">${p.description || "No description"}</p>
      <div class="pcard__progress">
        ${ProgressBar(p.progress.percent, { label: true, size: "md" })}
        <span class="muted">${p.progress.done} of ${p.progress.total} tasks done</span>
      </div>
      <div class="pcard__foot">
        ${AvatarStack(p.members, 4)}
        <span class="muted">${p.progress.inProgress} in progress</span>
      </div>
    </a>
  `;

  return () => html`
    <div class="page">
      <header class="page__head">
        <div>
          <h1>Projects</h1>
          <p class="muted">Everything your team is working on.</p>
        </div>
        ${Button("Create project", {
          variant: "filled",
          shape: "md",
          icon: AddIcon({ size: 18 }),
          onClick: () => openNewProject(),
        })}
      </header>

      ${!loaded()
        ? html`<div class="pgrid">${[0, 1, 2].map(() => html`<div class="pcard pcard--skeleton"></div>`)}</div>`
        : projects().length === 0
          ? html`
              <div class="empty">
                <h2>No projects yet</h2>
                <p>Create your first project to start tracking tasks and progress.</p>
                ${Button("Create project", { variant: "filled", shape: "md", onClick: () => openNewProject() })}
              </div>
            `
          : html`<div class="pgrid">${projects().map(card)}</div>`}
    </div>
  `;
};
