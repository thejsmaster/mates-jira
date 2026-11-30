import { atom, effect, html, nothing, onMount, renderApp, useUtils, x } from "mates";
// Marks the browser realm (enables renderApp) + wires RPC error reconstruction.
import "mates-fullstack/client";
import { useSocket } from "mates-fullstack/ws/client";
import { Avatar, Button } from "mates-ui";
import { DarkModeIcon } from "mates-icons/dark_mode";
import { LightModeIcon } from "mates-icons/light_mode";
import { LogoutIcon } from "mates-icons/logout";
import { MenuIcon } from "mates-icons/menu";
import { UploadIcon } from "mates-icons/upload";
import "./styles/app.css";
import { logout } from "../server/api/auth.js";
import { listProjects } from "../server/api/projects.js";
import type { Project, PublicUser } from "../shared/types.js";
import { NewProjectDialog } from "./Components/NewProjectDialog.js";
import { Sidebar } from "./Components/Sidebar.js";
import { RouterPage } from "./Router/RouterPage.js";
import {
  NEW_PROJECT_EVENT,
  avatarUrl,
  emitChanged,
  fetchMe,
  listenChanged,
  showError,
  showSuccess,
} from "./state.js";

export const App = () => {
  const { navigateTo, pathAtom, themeAtom } = useUtils();
  const user = atom<PublicUser | null>(null);
  const ready = atom(false);
  const projects = atom<Project[]>([]);
  const sidebarOpen = atom(false);
  const menuOpen = atom(false);
  const newProjectOpen = atom(false);

  // Session check on boot and on every route change (covers login/logout).
  effect(() => {
    const path = pathAtom();
    void fetchMe().then((u) => {
      user.set(u);
      ready.set(true);
      if (!u && path !== "/auth") navigateTo("/auth", true);
      else if (u && (path === "/auth" || path === "/")) navigateTo("/projects", true);
    });
  });

  const loadProjects = async () => {
    if (!user.val) return;
    try {
      projects.set(await listProjects());
    } catch {
      /* session expired: the next route change bounces to /auth */
    }
  };

  effect(() => {
    if (user()) void loadProjects();
    else projects.set([]);
  });

  // One socket for the whole app; server pushes "changed" to the user's room
  // and we re-broadcast it to whichever views are mounted.
  const live = useSocket(
    "/socket/live",
    (conn) =>
      conn.subscribe("changed", (data) => {
        const d = (data ?? {}) as { projectId?: number; what?: string; id?: number };
        emitChanged({ projectId: d.projectId, what: d.what, id: d.id });
      }),
    { autoConnect: false },
  );
  let socketOn = false;
  effect(() => {
    const signedIn = Boolean(user());
    if (signedIn && !socketOn) {
      socketOn = true;
      live.connect();
    } else if (!signedIn && socketOn) {
      socketOn = false;
      live.disconnect();
    }
  });

  onMount(() => {
    const offChanged = listenChanged(() => void loadProjects());
    const openNew = () => newProjectOpen.set(true);
    window.addEventListener(NEW_PROJECT_EVENT, openNew);
    return () => {
      offChanged();
      window.removeEventListener(NEW_PROJECT_EVENT, openNew);
    };
  });

  const signOut = async () => {
    menuOpen.set(false);
    try {
      await logout();
    } finally {
      user.set(null);
      navigateTo("/auth");
    }
  };

  const uploadAvatar = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const body = new FormData();
    body.append("file", file);
    try {
      const res = await fetch("/rest/avatar", { method: "POST", body, credentials: "include" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Upload failed");
      user.set(await fetchMe());
      emitChanged({ what: "project" });
      showSuccess("Profile picture updated");
    } catch (err) {
      showError(err);
    }
  };

  return () => {
    const u = user();
    const path = pathAtom();

    if (!ready()) return html`<div class="boot">Loading…</div>`;
    if (!u || path === "/auth") return html`${x(RouterPage)}`;

    return html`
      <div class="shell">
        ${x(Sidebar, { projects, open: sidebarOpen })}
        <div class="shell__main">
          <header class="topbar">
            <button type="button" class="icon-btn topbar__menu" title="Menu" @click=${() => sidebarOpen.set(true)}>
              ${MenuIcon({ size: 22 })}
            </button>
            <div class="topbar__spacer"></div>
            ${Button("Create project", {
              variant: "filled",
              shape: "md",
              size: "sm",
              onClick: () => newProjectOpen.set(true),
            })}
            <button
              type="button"
              class="icon-btn"
              title="Toggle theme"
              @click=${() => themeAtom.toggle()}
            >
              ${themeAtom.resolved === "dark" ? LightModeIcon({ size: 20 }) : DarkModeIcon({ size: 20 })}
            </button>
            <div class="usermenu">
              <button type="button" class="usermenu__btn" title=${u.name} @click=${() => menuOpen.set(!menuOpen())}>
                ${Avatar({ name: u.name, src: avatarUrl(u.avatar), size: "sm" })}
              </button>
              ${menuOpen()
                ? html`
                    <div class="usermenu__scrim" @click=${() => menuOpen.set(false)}></div>
                    <div class="usermenu__panel" role="menu">
                      <div class="usermenu__who">
                        ${Avatar({ name: u.name, src: avatarUrl(u.avatar), size: "md" })}
                        <div>
                          <strong>${u.name}</strong>
                          <small>${u.email}${u.role === "admin" ? " · admin" : ""}</small>
                        </div>
                      </div>
                      <label class="usermenu__item">
                        ${UploadIcon({ size: 18 })}<span>Change picture</span>
                        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden @change=${uploadAvatar} />
                      </label>
                      <button type="button" class="usermenu__item" @click=${signOut}>
                        ${LogoutIcon({ size: 18 })}<span>Log out</span>
                      </button>
                    </div>
                  `
                : nothing}
            </div>
          </header>
          <main class="content">${x(RouterPage)}</main>
        </div>
        ${x(NewProjectDialog, { open: newProjectOpen, me: u })}
      </div>
    `;
  };
};

// Boot in the browser only.
if (typeof window !== "undefined") {
  renderApp(App, document.getElementById("app")!);
}
