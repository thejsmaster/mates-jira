import { atom, html, nothing, useUtils } from "mates";
import { Button, InputField, PasswordField } from "mates-ui";
import { CheckCircleIcon } from "mates-icons/check_circle";
import { login, register } from "../../server/api/auth.js";
import { errorMessage } from "../state.js";

export const Auth = () => {
  const { navigateTo } = useUtils();
  const mode = atom<"login" | "register">("login");
  const email = atom("");
  const name = atom("");
  const password = atom("");
  const error = atom("");
  const busy = atom(false);

  const switchMode = (next: "login" | "register") => {
    mode.set(next);
    error.set("");
  };

  const submit = async (e: Event) => {
    e.preventDefault();
    busy.set(true);
    error.set("");
    try {
      if (mode() === "login") {
        await login({ email: email(), password: password() });
      } else {
        await register({ email: email(), name: name(), password: password() });
      }
      password.set("");
      navigateTo("/projects");
    } catch (err) {
      error.set(errorMessage(err));
    } finally {
      busy.set(false);
    }
  };

  const point = (text: string) => html`<li>${CheckCircleIcon({ size: 20 })}<span>${text}</span></li>`;

  return () => html`
    <div class="auth">
      <section class="auth__hero">
        <div class="auth__brand"><span class="brand-mark">M</span> Mates Jira</div>
        <h1>Plan the work.<br />See the progress.</h1>
        <ul>
          ${point("Projects with a lead, members and a live progress bar")}
          ${point("Tasks with subtasks, priorities, assignees and due dates")}
          ${point("A drag-and-drop board that updates for everyone, instantly")}
        </ul>
      </section>

      <section class="auth__panel">
        <form class="auth__card" @submit=${submit}>
          <h2>${mode() === "login" ? "Log in to continue" : "Create your account"}</h2>
          ${mode() === "register"
            ? InputField({ label: "Full name", value: name, autocomplete: "name", placeholder: "Ada Lovelace" })
            : nothing}
          ${InputField({
            label: "Email",
            type: "email",
            value: email,
            autocomplete: "email",
            placeholder: "you@team.dev",
          })}
          ${PasswordField({
            label: "Password",
            value: password,
            autocomplete: mode() === "login" ? "current-password" : "new-password",
            helperText: mode() === "register" ? "At least 8 characters" : undefined,
          })}
          ${error() ? html`<p class="form-error" role="alert">${error()}</p>` : nothing}
          ${Button(mode() === "login" ? "Log in" : "Create account", {
            type: "submit",
            variant: "filled",
            shape: "md",
            size: "lg",
            fullWidth: true,
            loading: busy(),
            disabled: busy(),
          })}
          <p class="auth__switch">
            ${mode() === "login"
              ? html`New here? <a href="#" @click=${(e: Event) => (e.preventDefault(), switchMode("register"))}>Create an account</a>`
              : html`Have an account? <a href="#" @click=${(e: Event) => (e.preventDefault(), switchMode("login"))}>Log in</a>`}
          </p>
          ${mode() === "register"
            ? html`<p class="auth__hint">The first account becomes the admin and gets a demo project with teammates (password <code>password123</code>).</p>`
            : nothing}
        </form>
      </section>
    </div>
  `;
};
