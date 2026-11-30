import { Router, html } from "mates";
import { Auth } from "../Features/Auth.js";
import { Board } from "../Features/Board.js";
import { NotFound } from "../Features/NotFound.js";
import { ProjectSettings } from "../Features/ProjectSettings.js";
import { Projects } from "../Features/Projects.js";

/** Exactly one router outlet per app. Task details are a drawer (?task=ID). */
export const RouterPage = () => {
  const outlet = Router(
    [
      { path: "/", component: Projects },
      { path: "/projects", component: Projects },
      { path: "/projects/:id", component: Board },
      { path: "/projects/:id/settings", component: ProjectSettings },
      { path: "/auth", component: Auth },
    ],
    NotFound,
  );
  return () => html`${outlet}`;
};
