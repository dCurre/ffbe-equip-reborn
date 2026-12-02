---
name: develop-rules
description: >-
  Use when analysing or changing FFBE Equip Reborn code/files (features, fixes, cleanup, refactors,
  dependencies, or removing code). Read `angular-developer` only for Angular APIs the repo does not already use; for commits/pushes,
  use `push`.
---

# Development rules

- Before wrapping up any major feature or refactoring, always run `/drywall:scan` to verify that no duplicated code was introduced.
- New UI texts go in `src/app/strings/en.ts`; new colours are tokens defined in every file of `src/themes/` (no literals in templates or component code/CSS). First reuse a string or token with the same meaning (a text used twice goes in `COMMON`). Exceptions: `references/decisions.md`.
- Before calling code unused, grep all references (`src/`, `public/`, `tools/`, JSON, dynamic names; `git log -S`). State what you did not verify. Ask when ambiguous. For legacy ports, compare with the original JS/HTML/CSS and note differences.
- After code changes run `npx ng build` and `npx ng test --watch=false`; report failures.
- Dependencies: give the owner the `npm install`/`npm uninstall` command; don't edit `package.json` by hand.
- Files are CRLF (`core.autocrlf=true`); if an edit fails, reread the lines first.
- Before changing something that looks unfinished or inconsistent, check `references/decisions.md`; write there new choices of the owner (not in the roadmap).
- Never remove or weaken credits to Lyrgard, sailorsben and contributors (README, LICENSE, `package.json`).
