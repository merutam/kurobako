// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The login is kept in a cookie for HTTPS alone. Without it, a browser drops the cookie and the right
// key only leads to the same form: said before one tries (server/login.tsx).
document.addEventListener("DOMContentLoaded", () => {
  const notice = document.getElementById("needs-https");
  if (notice && !window.isSecureContext) notice.hidden = false;
});
