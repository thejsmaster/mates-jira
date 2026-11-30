import { html, useUtils } from "mates";
import type { AtomType, Props } from "mates";
import { AddIcon } from "mates-icons/add";
import { FolderIcon } from "mates-icons/folder";
import type { Project } from "../../shared/types.js";
import { openNewProject } from "../state.js";
import { ProjectTile } from "./bits.js";

type SidebarProps = {
  projects: AtomType<Project[]>;
  open: AtomType<boolean>;
};

export const Sidebar = (propsFn: Props<SidebarProps>) => {
  const { navigateTo, pathAtom } = useUtils();

  const go = (path: string) => (e: Event) => {
    e.preventDefault();
    propsFn().open.set(false);
    navigateTo(path);
  };

  return () => {
    const path = pathAtom();
    const projects = propsFn().projects();
    const isOn = (p: Project) => path === `/projects/${p.id}` || path.startsWith(`/projects/${p.id}/`);

    return html`
      <aside class="sidebar ${propsFn().open() ? "sidebar--open" : ""}">
        <a class="sidebar__brand" href="/projects" @click=${go("/projects")}>
          <span class="brand-mark">M</span>
          <span>Mates Jira</span>
        </a>

        <nav class="sidebar__nav" aria-label="Main">
          <a
            href="/projects"
            class="nav-item ${path === "/projects" || path === "/" ? "nav-item--on" : ""}"
            @click=${go("/projects")}
          >
            ${FolderIcon({ size: 20 })}<span>All projects</span>
          </a>
        </nav>

        <div class="sidebar__section">
          <span>Projects</span>
          <button type="button" class="icon-btn" title="Create project" @click=${() => openNewProject()}>
            ${AddIcon({ size: 18 })}
          </button>
        </div>

        <nav class="sidebar__projects" aria-label="Projects">
          ${projects.length === 0
            ? html`<p class="sidebar__empty">No projects yet</p>`
            : projects.map(
                (p) => html`
                  <a
                    href="/projects/${p.id}"
                    class="nav-item ${isOn(p) ? "nav-item--on" : ""}"
                    @click=${go(`/projects/${p.id}`)}
                  >
                    ${ProjectTile(p.key, "sm")}
                    <span class="nav-item__text">${p.name}</span>
                    <span class="nav-item__pct">${p.progress.percent}%</span>
                  </a>
                `,
              )}
        </nav>
      </aside>
      ${propsFn().open() ? html`<div class="sidebar-scrim" @click=${() => propsFn().open.set(false)}></div>` : ""}
    `;
  };
};
