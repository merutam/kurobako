#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 Kurobako contributors
#
# WebKit for the browser tests on NixOS, which does not run the one Playwright downloads (elsewhere:
# bunx playwright install webkit). It must be of Playwright's own version, or nearly: with a new
# @playwright/test, take a nixpkgs whose playwright-driver is as new.
#
#   ops/webkit.sh        puts it in .checks/webkit, where playwright.config.ts finds it
set -euo pipefail
cd "$(dirname "$0")/.."
# playwright-driver 1.65.2
nixpkgs=08188e72276848880a783b2a36619fe3766f3173
mkdir -p .checks
nix build --out-link .checks/webkit "github:NixOS/nixpkgs/$nixpkgs#playwright-driver.components.webkit"
echo "WebKit is in .checks/webkit."
