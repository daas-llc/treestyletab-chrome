# Contributing to Tree Style Tab for Chrome

Thank you for contributing to **Tree Style Tab for Chrome** (an MV3 port inspired by [piroor/treestyletab](https://github.com/piroor/treestyletab) by YUKI "Piro" Hiroshi).

All changes reach `main` through pull requests with passing CI checks. Direct pushes and force pushes to `main` are disabled.

## Repository Layout

- `webextensions/compat/` — Chrome MV3 compatibility adapters, Service Worker session/restart persistence (`sessions-store.js`), and hover-drawer helpers. Keep Chrome-specific API shims isolated here.
- `webextensions/background/`, `webextensions/common/`, `webextensions/sidebar/`, `webextensions/options/` — Core extension modules kept structurally aligned with upstream Tree Style Tab.
- `webextensions/_locales/` — Localized strings (`en/messages.json` is the default locale).
- `webextensions/tools/` — Build scripts (icon generation, `extlib` patching, SVG patching).
- `tests/unit/` — Node.js unit tests (run without a browser).
- `submodules/` — Upstream shared libraries copied into `webextensions/extlib/` during build.
- `store-assets/` — Chrome Web Store screenshots and promotional images (excluded from release zips).

Never edit or commit generated files (`dist/`, `*.zip`, `webextensions/extlib/`, `webextensions/resources/icons/chrome/`).

## Software Engineering Best Practices

- **Isolate Chrome MV3 adapters:** Place new Chrome-specific shims in `webextensions/compat/` rather than scattering browser conditionals across upstream-derived modules.
- **Follow Manifest V3 constraints:**
  - Use `async`/`await` for all extension APIs and handle promise rejections explicitly.
  - Assume the Service Worker can terminate at any time; persist state in `chrome.storage` instead of module globals, and avoid long-lived `setInterval`/`setTimeout` timers.
  - Never introduce `eval()`, `new Function()`, inline `<script>` tags, inline event handlers, or remotely hosted code.
  - Validate `sender.id` and `sender.url` origin on every privileged `runtime.onMessage` and external messaging listener.
  - Never persist Incognito tab URLs, titles, or screenshots to disk (`chrome.storage.local`) or shared session tombstones.
- **Keep changes minimal and scoped:** Solve the task cleanly without unrelated refactors or unnecessary dependencies.
- **Preserve licenses and headers:** Original Chrome MV3 port files use the **MIT License** (`LICENSE`). Files copied or derived from upstream Tree Style Tab retain their original per-file license headers (MPL 2.0 by default; see `COPYING.txt` and `licenses/`).
- **Keep dependencies tight:** Pin new dependencies explicitly and avoid unmaintained packages.

## Guidelines for Human Contributors and AI Agents

Whether you are a human contributor or an AI coding agent working in this repository:

1. **Read before modifying:** Inspect neighboring modules and `webextensions/compat/` before adding new helpers or changing behavior.
2. **Verify locally before opening a PR:**

   ```bash
   make lint
   make knip       # advisory dead-code check
   make test-unit
   make all
   ```

   Confirm `treestyletab-chrome.zip` contains only runtime extension files (no tests, docs, dotfiles, or `store-assets/`).
3. **Keep store & privacy docs in sync:** Whenever a change modifies `webextensions/manifest.json` permissions, storage/sync behavior, data handling, or user-facing features, update [CHROMEWEBSTORE.md](./CHROMEWEBSTORE.md) and [PRIVACY.md](./PRIVACY.md) in the same PR.
4. **Never commit secrets or internal scratch files:** Do not commit credentials, tokens, `.env` files, or private local analysis artifacts.
5. **Test behavior, not just syntax:** Add or update unit tests in `tests/unit/suites/` for bug fixes, security hardening, and compatibility adapters. When changing UI or Chrome-only APIs, load `dist/chrome/` unpacked in Chrome and note the manual checks performed.
6. **Be transparent about verification:** Clearly state which commands and manual checks were run—and note anything that could not be verified.

## Communication & Commit / PR Message Format

Write commits and pull requests for a human code reviewer who has no context on your local session or chat history.

- Use an **active voice**, stay concise, remove filler words, and express ideas affirmatively.
- Bridge high-level user/system impact to concrete code identifiers (file paths, functions, classes).
- Avoid vague summaries like "updated code" or "fixed bug." Explain _what_ changed, _why_ it matters, and _how_ it works.
- Follow the repository message template (matching `~/.gitmessage`):

```text
TITLE

## Description
1. Explain WHAT changed in plain English, anchoring explanations with specific
   file names, classes, or functions so a reviewer can map the narrative to
   the diff.

## Motivation
1. Explain WHY this change is necessary. Focus on user impact, reliability,
   security, or requirements, and link relevant issues or references.

## Testing Done
1. Describe HOW you verified the change works and avoids regressions. Include
   automated test commands run and manual verification steps.

## Backwards Compatibility
1. State whether this introduces breaking changes, coordinated rollout needs,
   new permissions/dependencies, or migration steps. If none, explain why it
   is safe.
```

### Title Rules

- Single sentence summarizing the core change in imperative mood (e.g., `Added`, `Fixed`, `Refactored`, `Integrated` — or `Add`, `Fix`, `Refactor`).
- Strictly under **72 characters** (aim for under 70 so it does not truncate in Git UIs).
- Do not end with a period.

## Submitting a Pull Request

1. Create a feature branch from `main` (e.g., `git checkout -b fix/incognito-cache`).
2. Keep each PR focused on a single cohesive change.
3. Fill out `.github/PULL_REQUEST_TEMPLATE.md` completely.
4. Wait for the `CI` job in `.github/workflows/ci.yml` (`make check-version`, `make lint`, `make knip`, `make test-unit`, `make all`, and package hygiene checks) to pass before merging. Each PR also uploads an immutable snapshot artifact (`treestyletab-chrome-<version>-snapshot-<sha>`) with `SHA256SUMS.txt` and `build-metadata.json` for sideload testing.
5. Changes accumulate on `main` without triggering a release build while the current `v<version>` git tag already exists. When ready to cut a release, run `make set-version VERSION=x.y.z` (syncing `webextensions/manifest.json`, `webextensions/package.json`, and `webextensions/package-lock.json`), add a row to `CHROMEWEBSTORE.md` Version History, verify with `make check-version`, and merge to `main`. The unified `CI/CD` workflow builds one immutable artifact, verifies its SHA-256 checksum across the GitHub Release and Chrome Web Store API v2 promotion stages, and skips CWS upload cleanly (succeeding) if that version already exists in the Chrome Web Store.
