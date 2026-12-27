// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { LOGIN_PATH } from "../../domain/routing";
import type { SiteView } from "./components/layout";
import { TextPage } from "./components/page";

/** A plain form that works without a script; the admin's page has it too. */
export const LoginForm = ({
  action,
  label,
  next,
  error,
  hidden = false,
}: {
  action: string;
  label: string;
  next?: string;
  error: string;
  hidden?: boolean;
}) => (
  <form id="login-form" class="form" method="post" action={action} hidden={hidden || undefined}>
    {next === undefined ? null : <input type="hidden" name="next" value={next} />}
    <label for="key">{label}</label>
    <input id="key" name="key" type="password" autocomplete="current-password" required />
    <p class={error ? "status error" : "status"} role="status" aria-live="polite">
      {error}
    </p>
    <button type="submit" class="primary">
      Log in
    </button>
  </form>
);

export const LoginPage = ({
  site,
  next = "/",
  error = "",
}: {
  site: SiteView;
  next?: string;
  error?: string;
}) => (
  <TextPage site={site} heading="Log in" locked low>
    <p class="intro">This Kurobako is private.</p>
    <LoginForm action={`${site.basePath}${LOGIN_PATH}`} label="Key" next={next} error={error} />
  </TextPage>
);
