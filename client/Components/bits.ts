/**
 * Small presentational helpers. Plain functions that return templates, not
 * components (no state, so no setup layer needed).
 */
import { html, nothing } from "mates";
import { Avatar } from "mates-ui";
import { KeyboardArrowDownIcon } from "mates-icons/keyboard_arrow_down";
import { KeyboardArrowUpIcon } from "mates-icons/keyboard_arrow_up";
import { KeyboardDoubleArrowUpIcon } from "mates-icons/keyboard_double_arrow_up";
import type { Priority, Progress, Status, UserRef } from "../../shared/types.js";
import { PRIORITY_LABEL, STATUS_LABEL } from "../constants.js";
import { avatarUrl, tileColor } from "../state.js";

type AvatarSize = "xs" | "sm" | "md" | "lg";

export const UserAvatar = (user: UserRef | null, size: AvatarSize = "sm") =>
  user
    ? Avatar({ name: user.name, src: avatarUrl(user.avatar), size, tooltip: user.name, classes: "j-avatar" })
    : Avatar({ size, classes: "j-avatar j-avatar--empty", tooltip: "Unassigned" });

export const AvatarStack = (users: UserRef[], max = 4, size: AvatarSize = "sm") => html`
  <span class="j-stack">
    ${users.slice(0, max).map((u) => UserAvatar(u, size))}
    ${users.length > max ? html`<span class="j-stack__more">+${users.length - max}</span>` : nothing}
  </span>
`;

export const PriorityIcon = (priority: Priority, size = 16) => {
  const icon =
    priority === "high"
      ? KeyboardDoubleArrowUpIcon({ size })
      : priority === "medium"
        ? KeyboardArrowUpIcon({ size })
        : KeyboardArrowDownIcon({ size });
  return html`<span class="prio prio--${priority}" title="${PRIORITY_LABEL[priority]} priority">${icon}</span>`;
};

export const StatusLozenge = (status: Status) =>
  html`<span class="lozenge lozenge--${status}">${STATUS_LABEL[status]}</span>`;

/** Thin progress bar (0-100). */
export const ProgressBar = (percent: number, opts: { label?: boolean; size?: "sm" | "md" } = {}) => html`
  <span class="pbar pbar--${opts.size ?? "sm"} ${percent >= 100 ? "pbar--done" : ""}">
    <span class="pbar__track"><span class="pbar__fill" style="width:${Math.max(0, Math.min(100, percent))}%"></span></span>
    ${opts.label ? html`<span class="pbar__label">${percent}%</span>` : nothing}
  </span>
`;

/** Stacked bar: done / in progress / to do. */
export const ProjectProgressBar = (p: Progress) => {
  const pct = (n: number) => (p.total ? (n / p.total) * 100 : 0);
  return html`
    <span class="pstack" title="${p.done} done, ${p.inProgress} in progress, ${p.todo} to do">
      <span class="pstack__seg pstack__seg--done" style="width:${pct(p.done)}%"></span>
      <span class="pstack__seg pstack__seg--progress" style="width:${pct(p.inProgress)}%"></span>
    </span>
  `;
};

export const ProjectTile = (key: string, size: "sm" | "md" | "lg" = "md") =>
  html`<span class="tile tile--${size}" style="background:${tileColor(key)}">${key.slice(0, 2)}</span>`;
