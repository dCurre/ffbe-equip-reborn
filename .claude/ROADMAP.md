# Roadmap — FFBE Equip Reborn

Open tasks only (delete done items). Facts go in the `ffbe-data-sources` references, wanted choices in `develop-rules/references/decisions.md`. Push to `master` → GitHub Pages (static only).

## FFBE Offline save import (facts: `ffbe-data-sources`, `references/offline-ids.md`)
- Check on the live users' wiki: the Google Drive "Manage apps" deletion step, the Parameter challenges text.
- Esper `20` (Garuda) mapped, not tried with a save that has it; 18 of the 111 stages with objectives have no objective text.
- Owner to decide: unit ids ending `17` of units born NV (Brave Shift) are counted as one more NV copy (432 ids, 330 in `gameIds.json`); refuse or leave. The sample save has none; the wiki says not to send them.
- Ids: 316 unit forms unknown (per-banner summon files, story rewards not checked); earlier confirmations ending `17` / `37` not reviewed (e.g. Careena `810000617`); 19 units have the fragment under another id (`882…`, not shown); 17 of 144 enhancements dropped (e.g. `410040`, `410240`); materia accepted by name only (Proud Thief `504228287`: +20% dual wield in game, +50% on site; others not searched).
- Skills per unit (ids and names, not effects), real differences: Anomalie Guard / Stop Guard / Light Veil (Dark Fina, Zell, Val, Careena), 1–7 skills of Ling, Aloha Lasswell, Rubicante, Barbariccia, Scarmiglione, Gabranth, Lilikin Yuna, Ray Jack, Eve. Suspected game bug (check in game before telling Elvlin): Duane, Abigail, Melissa, Nora also list the Japan skills of Hyoh, Duane, Elena, Richt. No script repeats the check: offer `tools/units/check.mjs`.

## Domain ffbeequipreborn.com
- Enable "Enforce HTTPS" in GitHub Pages; check an old `github.io` link redirects and Google login works; then remove `https://dcurre.github.io` from the Google OAuth origins and disable + delete the old client secret (only the old Worker uses it).
- Worker is on `api.ffbeequipreborn.com`; old shared links are read from the previous one (`OLD_LINK_STORE_URL`) on first use: keep it running, or export its KV first.

## Bugs and technical debt
- `index.html` CSP allows `api.github.com`, no use found in `src/app`.
- **Optimizer golden fails (found 2026-12-02, already before removing "Force use of TMR"):** `test.optimizerGolden.js` 3/3 give other builds (higher avg); find the change or run `test:golden:update` if intended.
- **Merged GL + JP data** (`public/ALL`; see `references/site-data.md`): JP users' saves (`*_JP.json`) are not read (merge into GL); old links and builds with `server=JP` or JP ids; items of both servers keep GL access; wiki links of JP-only items and of unit Madam may not exist; `ServerContext.server` is always `GL` (Drive file names), could be simplified.
- **Japanese names:** 1209 items and 49 vision cards, no English source chosen.
- **GL / JP switch in the Builder (postponed by owner):** `GL | JP` button before the Brave Shift one, loads the `variantOf` counterpart.
  - Agreed: Builder only, only with a counterpart, build restarts without asking, `[JP]` entries stay listed, equipment source unchanged; if only base or only Brave Shift differs, button on that form.
  - To confirm: from a JP-only Brave Shift go to the Global base; always load the other version's highest rarity; with "only NV" show the loaded unit's name anyway, filter stays on.
- **Images and credits:** 19 vision card icons and Holiday Hero have no picture in any source; ask `DaddyRaegen/ffbe_asset_dump` owner (no license); check `NVPlus.png` license; add by hand if needed the JP card effect rules (`8017, 8018, 8027, 8029, 7952`); 9 rarity icons missing (`unit-picture.ts`); saved teams show the base picture; `unit-result.ts` builds its own picture name.
- **NV+:** no LB level cap 50, no EX ability slot, builder list shows text "NV+" only, NVA units from a lower rarity not covered. Save import reads NV+ from id ending `27` (born NV), replacing a hand-set `nvPlus`; `limit_ex_level`, `lb_level` not read.
- **Copies by rarity:** `useStmrSource` does not update `base`.
- **Imperial Robe+ / ++:** `special: ["twoHanded"]` in `public/ALL/data.json` (wiki: no effect), so the Encyclopedia two-handed filter shows them.
- **Goal desirable elements never read:** `data-storage.ts` checks the nonexistent `unitBuild._formula` (as old site). Reading `unitBuild.formula` may change optimizer results: compare first.
- **Dual wield cap:** Builder shows 600% (`DUAL_WIELD_SHOWN_CAP`), calculation caps masteries at 400% (`getStatBonusCap`, `tdw`, `tdh`): check game value.
- **`improvedDW`** (effect 106, 100 units) not applied: check in game with two weapons before changing `getChainMult` / chain stat.
- **Not modelled:** LB modifier boosts of abilities starting with battle or turn (effect 171, 413 skills); LBs/skills that start another skill later (254 effects, 101 units).
- **Unit data:** Duran, Angela `[JP]` (312000505, 312000605) not linked to Global (312000517, 312000617); Duran `[JP]` role `null`. No picture for Blade Prison, Torrential Slash.
- **JP Espers:** Bismarck missing in `icon-map.ts` / `espers.css` (only the Altema 3★ icon); verify hand values (Odin, Kokuryu conditional bonuses, Anima `lbDamage`, Garuda `jumpDamage`); 13 ability names are my translations.
- **Test gaps:** monster data (only `static-data.spec.ts`), `computeFarmableStmr`, `getItemEntry` with inventory, optimizer owned-only / esper / forced-TMR.
- **Contrast:** dark theme links `#2a9fd6` on panel 4.42:1; `--color-danger` on panel 4.0:1 light, 3.3:1 dark (4.5 wanted).
- **Esper page keyboard access:** make tabs, board nodes, table headers (+`aria-sort`) and table Esper name real buttons; node wiki link needs an accessible name.
- **My Units, "Remove all":** offers only the CSV copy, which cannot be imported back.

## Code quality and optimizer
- **"Allow use of" by default (postponed by owner 2026-12-02):** measured on 15 7★/NV units (20 items/type): ×12 time, better build on 9/15 (+13% to +74%). Idea: try only the sources that unlock a type with better items. Check one big gain in game first (Four Winds Physalis).
- **Types (`noImplicitAny` on):** items and skills of the engine are still open (`[field: string]: any`, many `var x: any`, `!` where a value is assumed); `src/app/data-files.spec.ts` checks only the basic fields of units, search, released units and items (not Espers, vision cards, monsters, skill effects).
- **Unit code:** optimizer takes `unit-build` / `unit-form` as `any`; `number`/`base` and `nv`/`exCopies`/`exRank` of owned units are synced by hand (changing touches saved data).
- **Duplicated code** not reviewed: `esper-header.css`/`styles.css`, `unit-card.css`, `unit-card.html`.
- **Differences from old Builder:** multicast skill selects without icons, "+ options" icon and centered "Imbue(s)" label of unit panel, lighter pot colors on dark, blue inactive tab text, placeholder monster icon. Compare other pages when touched.
- **Encyclopedia (open):** picked item not in the URL; target-unit panel stays in Stats.
- **Save import wiki page:** "a full save replaces everything" updated in `.cache/wiki`, not published to the wiki yet.
- **Unit Search performance (to do):** draw 5 results at a time, not 20 (`PAGE_SIZE`; `showMoreOnScroll` must observe again after each page).
- **Builder redesign (A3i6) rejected (2026-12-02):** the owner found it more confusing than master, also after a UX review; the Builder files went back to commit `75b35c61d` (the master layout, keeping JP items, Unit Search → Builder and the shared enemy). The two redesign commits stay in the history (`9b80031b4`, `1cba9f7a2`): ask what was disliked before a new design.
- **Builder:** Parameter challenges lack dimmed page; throttle "Builds tried"; stop notice should be `info`; Brave Shift per-form buffs are shared by both forms; algorithm tries far fewer builds than old page (compare pool and type combinations).
- **Optimizer review** (`buildOptimizer`, `typeCombinationGenerator`, `itemPool`, `optimizerWebWorker`, `formula`):
  - 15 `NaN` across 5 skills (e.g. 1380140): physical damage uses `mpCoef` without `coef`.
  - Delayed-damage skills (Covering Fire, Missile Shelter, Spiteful Blade): wiki Physical, data `None`. Verify weapon / final variance on Fixed attacks.
  - `calculateStatValue` floors non-ATK stats: not confirmed in game.
- **Icon tooltips:** `icon-map.ts` titles are drafts; encyclopedia choice tooltips could use that table.
- **UI strings left:** `src/core` texts (enhancement labels, item types, series, formula errors; it does not import app strings); search texts of `game/helpers/item.ts` and `unit-search-model.ts` repeat page texts; split sentences need whole ones with placeholders.

## Features
- **Builder, one entry per unit + rarity selector** next to pots button; the choice is the `-<rarity>` id suffix (`unit-loader.ts`, `builderState.unitOptions`), also read by shared links, saved teams, parameter challenges. Owner chose one entry per rarity for now (2026-12-02).
- **Builder lower rarities, still missing:** Holiday Hero 4★/5★ (no source). LB names of the forms are English in every language. Unit Search shows only the max rarity. Check on screen: list entries per rarity, owned filter, level menu 1–top under 7★, stats/skills/LB of a lower form; Builder load time with the 10.7 MB `unitsWithPassives.json`.
- **Builder filter:** "NVA+ only" beside "Only Nv Units".
- **Rarity stars:** `★`/`☆` characters left in `unit-panel.ts`, Esper table, `target-unit-panel.html`, `unit-skill.html`, `item-name.html` (dropdowns and copied text stay characters).
- **Esper page:** mockup's "Auto Activate (top priority)" button missing.

## Events (pipeline facts: `references/site-data.md`)
- Event ids matched by name, not checked (`match` in `events.json`).
- Missing: monsters for ~2,600 of 12,900 missions; stats for 330 `unknown` monsters; banners for Farplane and ~30 events; events without full boss stats are left out (looser rule could restore); labels for same-name dungeons (difficulty or [1] [2], undecided); ~50 near-duplicate type names; check dungeons shared by two events (Festival of the Autumn Moon / The Misty Bamboo Forest, Holiday Road / Challenge the Great Count).
- Stats: no published ATK / MAG for Alexander, Anima, Asura, Fenrir, Kokuryu, Phoenix, Delanbo, Bahamut 2★; `table` stats (JP, story too) and Farplane DEF/SPR 25 not compared with Global; sources differ on Dark Siren / Dark Ifrit DEF, Tetra Sylphid 3★. Names English only; 176 stages know only the last battle, 324 only the battle count.
- Story tab: no dates, banners, wiki links; side stories (world 10) left out; 10 unnamed stages.