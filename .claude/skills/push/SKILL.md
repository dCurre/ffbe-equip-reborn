---
name: push
description: >-
  Commit and push changes for the FFBE Equip Reborn repository. Use whenever the user asks to
  commit, push, ship, publish, or deploy changes (including "pusha", "committa", "fai il push",
  "pubblica", or "manda online"). Pushing to master publishes the live website.
---

# Push workflow

Pushing `master` deploys the site via GitHub Actions (https://ffbeequipreborn.com/).

## Rules
- English commit messages, no Claude attribution lines.
- Commit only when asked; "committa" = commit, no push. "push"/"pusha"/"pubblica" is enough authorization to push.
- If the user wants to test first, give test steps and wait. Stop and report any failed check.

## Steps
1. `git branch --show-current; git status --short; git config user.name; git config user.email` — confirm the identity is right, else stop and ask. Remove a stale `.git/index.lock` only if no git process is running.
2. Risky untested changes (pages, paths, data, `public/`): recommend testing first.
3. `git diff --stat`. With `core.autocrlf=true`, a whole-file diff means stray `\r`: fix line endings. Validate changed JSON with `node -e "JSON.parse(require('fs').readFileSync('<file>','utf8'))"`.
4. Update `.claude/ROADMAP.md`: remove done items, add new open work (no `[x]`). What is pushed counts as tested by the owner: when pushing, delete its done items **and** every "check / review on screen" item about it (also older pushed work still listed); never write that pushed work is still to be tested. Keep only real open work (bugs, missing features, data to verify). A commit without push keeps its checks. Then `git add -A` and review `git status --short`.
5. One commit: imperative English subject, body bullets for non-trivial changes (`git commit -q -F -` with a heredoc).
6. Before pushing `master`, run the deploy steps (`.github/workflows/`) on a clean checkout of the commit, so uncommitted or untracked files cannot make them pass. No `node_modules` junction: `npm ci` there.
   ```bash
   d="$(mktemp -d)/ci"; git worktree add -q --detach "$d" HEAD
   (cd "$d" && node tools/generateUnitFiles.js --force && npm ci && npm test && npx ng test --watch=false && npx ng build); echo "exit $?"
   git worktree remove --force "$d"
   ```
   Not `exit 0`: do not push, report the failure.
7. Push only if authorized: `git push origin <branch>` (`-u` for a new branch). Do not poll Actions or the live site unless asked.
