<!--
  Write for a human code reviewer who has no context on your local session.
  Use a concise, active voice, avoid filler language, and bridge high-level
  intent to specific files, classes, or functions.
  PR Title: imperative mood, strictly under 72 chars (aim < 70), no trailing period.
-->

## Description

1.

## Motivation

1.

## Testing Done

1.

## Backwards Compatibility

1.

## Release & Hygiene Checklist

- [ ] `make lint`, `make test-unit`, and `make all` pass locally (`make knip` reviewed if applicable)
- [ ] Updated `CHROMEWEBSTORE.md` / `PRIVACY.md` if permissions, storage, or user-facing behavior changed
- [ ] Verified no Incognito data leakage, `eval`/`new Function`, or unvalidated messaging handlers were introduced
- [ ] Updated version via `make set-version VERSION=x.y.z` and added a `CHROMEWEBSTORE.md` Version History row if this PR cuts a release
