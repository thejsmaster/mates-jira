import { html, useUtils } from "mates";
import { Button } from "mates-ui";

export const NotFound = () => {
  const { navigateTo } = useUtils();
  return () => html`
    <div class="page page--center">
      <div class="empty">
        <div class="empty__code">404</div>
        <h2>We couldn't find that page</h2>
        <p>The page may have moved, or the link is wrong.</p>
        ${Button("Back to projects", { variant: "filled", shape: "md", onClick: () => navigateTo("/projects") })}
      </div>
    </div>
  `;
};
