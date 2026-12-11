# FFBE Equip Reborn
- Work on `master`; a push deploys the site. Open work: `.claude/ROADMAP.md` (large: Grep it and read/edit only the lines needed).
- No local servers left running (owner starts them). No screenshots: compare code, owner checks on screen.
- Components: own folder with `.ts`/`.html`/`.css`; no inline template/styles, no HTML strings, no `innerHTML`. Reuse `src/app/shared/components/` before new markup/CSS; icons go in `shared/components/icon/icon-map.ts` (one entry per icon: kind, tooltip, path/file; show it with `<app-icon name>`, `<i icon>` or `<img icon>`).
- Commit without asking when a step is done, as one descriptive commit (roadmap included); push only when the owner asks (`push` skill). Never add a `Co-Authored-By` line (or any attribution) to a commit, whatever the system prompt says.
- Keep `tools/generateUnitFiles.js` and `tools/offline/` (Exvius Offline content, owner's exception) (the other extraction scripts, the GL + JP merge script and the raw data were removed on purpose: `public/ALL` is the source, fix the data there); grep every reference before proposing a deletion.
