# Roadmap — FFBE Equip Reborn

Open tasks only (delete done items; describe what is left, not what was done). The `push` skill updates this file. Deploy: push to `master` → GitHub Pages (static only).

## FFBE Offline save import (in `master`)
- **To close:**
  1. Merge with `enhancement/graphics` (one commit not in `master`: themes, header, footer, home, Esper pages, UI texts in `en.ts`): 17 files changed on both sides, conflicts likely; texts written in the code here (e.g. the save warning of `data-import.ts`) go to `en.ts`; check the new screens again after the merge.
  2. After the merge, write in `develop-rules/references/decisions.md` (only on that branch) the owner choices: My Units TMR / STMR pills show copies unlocked / owned, from the unit and never from the inventory (a new copy is to farm, a 7★ counts one); removing a copy takes out only the items of the unlocked copies lost; the edit dialog still shows the items owned and writes only a quantity the user changed; the TMR / STMR progress and the favourites of a save replace the ones of the site; a section missing from a save keeps the data of the site; the LB level is not wanted; the Japanese names are searchable, never shown.
- **Wiki for the developers (the goal of the branch):** page "Save file format" written in `.cache/wiki` (clone of the GitHub wiki, links added to Home and "Export and import data"), not committed or pushed. The owner reviews it; push it only after checking that the deploy is live (`importIds.json` and the full save rules). Update it when an import file changes. Its commented complete example and `full-save-example.json` (same data, valid JSON) change together. Its "Optional fields (not read yet)" section (`source`, equipped items, teams, account data) is documented only: the site reads none of it; slot `2` of `equipment` (empty in `campaign.json`, written as second hand) is not verified: the owner keeps the page as it is (2026-12-01), check it only if the site starts to read it. Ids: the page points to `public/ALL/importIds.json`, written by `import-ids.spec.ts` (after a change of the data or of `gameIds.json`, e.g. a `sync.mjs` run, delete it and run the tests).
- **GitHub wiki, users' page:** no export steps for the FFBE Offline save: the owner says there is no way to export it (2026-12-01), so the links removed from Units, Inventory and Data import stay out. Check on the live wiki the Google Drive "Manage apps" deletion step and the Parameter challenges text.
- **Save import, open:** Esper `20` (Garuda) is mapped, not tried with a save that has it; 18 of the 111 stages with objectives have no objective text on the site. Not wanted (owner, 2026-12-01): equipped items, materia and vision cards, saved teams, stat pots.
- **Brave Shift ids of units born NV (owner to decide: refuse them or leave them):** the id ending `17` is accepted by the unit import and counted as one more NV copy (432 ids, 330 of them in `gameIds.json`). The sample save has none; the wiki tells developers not to send them.
- **Ids of FFBE Offline** (checked 2026-12-01, v0.1.93):
  - Rules: site ids never change; only verified or confirmed ids pass (effects are never compared; `public/ALL/gameIds.json`, written by `node tools/ids/sync.mjs campaign.json`; confirmations in `tools/ids/confirmed.json`, `"game id": "site id"`; refused ids in `.cache/ids/pending.json`); when Elvlin changes, change the translation.
  - Matching a copy (Elvlin gives Japan items new ids `87…`, `88…`, `110000…`, `182…`): `QLfe23bu` of the game table with `sortId` of the site, then stats, name and the TMR / STMR of the unit (`9mu4boy7` / `C74EmZ1I` of `F_UNIT_MST`). Skills of items are not in their columns (read `F_ABILITY_MST`); card condition categories: `GPUkhv72` of `F_UNIT_MST`.
  - The six "[JP]" items added by hand to `data*.json` and `visionCards.json` (`870000002`, `870000005`, `870000008`, `871000002`, `873000001`, `883000028`) are dropped by a new `mergeServers.js` run (owner to check them on screen).
  - Kept refused: 16 equipment and Minwu card `202000401` (the id is taken); Kaito, Godrea, Emperor Foo 7★ (`401008507`, `…607`, `…707`: other units on the site, needs code); 96 guest / NPC forms (`70…`, `199…`, `256…`); 31 Brave Shift forms (owner's choice). Do not confirm again `810000637`, `810000937`, `820005527`, `820006627`: the unit import refuses their targets (removed by the owner, 2026-12-01). Not on the site: Excalibur (FFI), Festival Cap+ / Robe+.
  - Open: 316 unit forms unknown (per-banner summon files and story rewards not checked); confirmations ending `17` / `37` made earlier not reviewed (e.g. Careena `810000617`); 19 units have the fragment under another id (`882…`, not shown); 17 of the 144 enhancements are dropped (e.g. `410040`, `410240`); a materia is accepted by name only (Proud Thief `504228287` is +20% dual wield in the game, +50% on the site; others not searched).
  - Skills per unit (ids and names, not effects): real differences are Anomalie Guard / Stop Guard / Light Veil (Dark Fina, Zell, Val, Careena) and 1 to 7 skills of Ling, Aloha Lasswell, Rubicante, Barbariccia, Scarmiglione, Gabranth, Lilikin Yuna, Ray Jack, Eve. Suspected game bug (check in game before reporting to Elvlin): Duane, Abigail, Melissa and Nora also list the Japan skills of Hyoh, Duane, Elena and Richt. No script repeats this check: offer `tools/units/check.mjs`.

## Domain ffbeequipreborn.com
- After the switch: "Enforce HTTPS" in GitHub Pages; check an old `github.io` link redirects and the Google login works; then remove `https://dcurre.github.io` from the Google OAuth origins. Once the new login works, disable and delete the old Google client secret (only the old Worker uses it).
- Worker moved to `api.ffbeequipreborn.com`: old shared links are read from the previous Worker (`OLD_LINK_STORE_URL`) on first use; keep it running, or export its KV into the new one before removing it.

## Bugs and technical debt
- **Merged Global + Japan data** (`public/ALL`, `tools/mergeServers.js`; to run it restore `public/GL|JP` and `tools/GL|JP/sources/units.json` from the history, see its header): what users saved with the JP server (`*_JP.json`) is not read any more (merge it into the GL set); old links and saved builds with `server=JP` or JP ids; items in both servers keep the GL access; the wiki link of a JP-only item (and of the unit Madam) may not exist; `ServerContext.server` is always `GL` (name of the users' Drive files), could be simplified.
- **Japanese names:** items (1209) and vision cards (49) are still in Japanese, no English source chosen.
- **GL / JP switch in the Builder (postponed by the owner):** a `GL | JP` button before the Brave Shift one loading the counterpart linked by `variantOf`.
  - Agreed: only in the Builder, only where there is a counterpart; the build restarts without asking; `[JP]` entries stay in the list; the equipment source is not changed; if only the base or only the Brave Shift differs, the button is on that form.
  - To confirm: from a Brave Shift only Japan has, go to the Global base; always load the highest rarity of the other version; with "only NV" checked show the loaded unit's name anyway, leaving the filter on.
- **Missing images and credits:** 19 vision card icons (`vc_vignette_item_icon_*`, ids 1000101…) and Holiday Hero (777700004) have no picture in any source; `DaddyRaegen/ffbe_asset_dump` has no license file (ask the owner; the README credits it); license of `NVPlus.png` not checked. New JP vision cards have no effect rules (`8017, 8018, 8027, 8029, 7952`, add by hand if needed). 9 rarity icons missing (list in `unit-picture.ts`); saved teams show the base picture; `unit-result.ts` builds its own picture name.
- **NV+:** the LB level cap 50, the EX ability slot, the builder list shows the text "NV+" only; NVA units from a lower rarity not covered. The save import reads an NV+ copy from its id ending `27` (units born NV; seen in `campaign.json`), so an import replaces the `nvPlus` set by hand; `limit_ex_level` and `lb_level` are not read.
- **Copies by rarity:** `useStmrSource` does not update `base`.
- **Imperial Robe+ and ++** have `special: ["twoHanded"]` in `public/ALL/data.json` (wiki: no effect): the Encyclopedia "two-handed" filter shows them.
- **Desirable elements of the goal never read:** `data-storage.ts` checks `unitBuild._formula`, which does not exist (as on the old site). Reading `unitBuild.formula` may change the optimizer results: compare first.
- **Dual wield cap:** the Builder shows 600% (`DUAL_WIELD_SHOWN_CAP`) but the calculation caps masteries at 400% (`getStatBonusCap`, `tdw`, `tdh`). Check the game value.
- **`improvedDW`** (effect 106, 100 units) is not applied: check in game what it gives with two weapons before changing `getChainMult` and the chain stat.
- **Not modelled:** Limit Burst modifier boosts of abilities that start with the battle or turn (effect 171, 413 skills); LBs and skills that start another skill later (254 effects, 101 units).
- **Unit data:** Duran and Angela `[JP]` (312000505, 312000605) are not linked to the Global ones (312000517, 312000617); Duran `[JP]` has a `null` role. Blade Prison and Torrential Slash have no picture (text in the Unit Search filter).
- **JP Espers (Garuda, Bismarck):** Bismarck has no picture besides the Altema 3★ icon (missing in `icon-map.ts` and `espers.css`; `Bismarck_1/_2` are copies); 13 ability names (ids 620010-620090, 621000-621002, 600720) are my translations; hand values to verify: conditional bonuses of Odin and Kokuryu, Anima `lbDamage`, Garuda `jumpDamage`. The converter of the boards is not in the repo.
- **Test coverage gaps:** monster data (only `static-data.spec.ts`), `computeFarmableStmr`, `getItemEntry` with inventory, optimizer owned-only / esper / forced-TMR paths. Regenerate goldens only with `npm run test:golden:update`.

## Code quality and optimizer
- **Unit code:** the optimizer takes `unit-build` / `unit-form` as `any`; `number`/`base` and `nv`/`exCopies`/`exRank` of an owned unit are kept in step by hand (changing it touches saved data).
- **Duplicated code (jscpd 0.22%):** not reviewed: `esper-header.css`/`styles.css`, `unit-card.css`, `unit-card.html` (the other blocks left on purpose). Recheck: `npx jscpd src --ignore "**/*.spec.ts,**/strings/**"`.
- **Angular migration check:** compare each page with the old site (`git show 0e9eee65d:static/<file>`). Intended differences: negative goal resists ignored; no Export for Battle; the item of the slot being replaced does not count for the dual wield; `noFallthroughCasesInSwitch` off. Still different in the Builder: multicast skill selects without icons, the "+ options" icon and centered "Imbue(s)" label of the unit panel, lighter pot colors on the dark theme, blue inactive tab text, placeholder monster icon.
- **Unit Search performance (proposed, to do):** draw 5 results at a time instead of 20 (`PAGE_SIZE`; `showMoreOnScroll` must observe again after each page).
- **Builder:** Parameter challenges have no dimmed page, "Builds tried" not throttled, the stop notice should be `info`; per-form buffs of the Brave Shift are shared by the two forms; the algorithm tries far fewer builds than the old page (not explained: compare pool and type combinations).
- **Optimizer review** (`buildOptimizer`, `typeCombinationGenerator`, `itemPool`, `optimizerWebWorker`, `formula`):
  - 15 `NaN` values across 5 skills (e.g. 1380140): physical damage uses `mpCoef` without `coef`.
  - Delayed-damage skills (Covering Fire, Missile Shelter, Spiteful Blade): wiki says Physical, data says `None`. Verify weapon / final variance on Fixed attacks (`ffbe-data-sources` skill).
  - `calculateStatValue` floors non-ATK stats; not confirmed in game.
- **Icon tooltips:** the titles in `icon-map.ts` are drafts: check the wording; the encyclopedia choice tooltips could come from that table.
- **UI strings still outside `en.ts`:** `name:` literals, template literals with `${}`, `new Error` texts, `src/core` (for a real translation, split sentences need placeholders).

## Features
- **Builder, one entry per unit and a rarity selector** next to the pots button. The choice is the `-6` / `-7` suffix of the unit id (`unit-loader.ts`, `builderState.unitOptions`), also read by shared links, saved teams and parameter challenges.
- **Builder unit filters:** "NVA+ only" is missing beside "Only Nv Units".
- **Rarity stars:** still `★`/`☆` characters in `unit-panel.ts`, the Esper table, `target-unit-panel.html`, `unit-skill.html`, `item-name.html` (dropdown options and copied texts stay characters).
- **Esper page:** the "Auto Activate (top priority)" button of the mockup does not exist.

## Events
- **To verify:** the ids of the events were matched by name, not checked (`match` in `events.json`).
- **Missing data:** about 2,600 of 12,900 missions have no monster, 330 monsters have an `unknown` source (no stats); the Farplane and about 30 events have no banner; events without full boss stats are left out (a looser rule could bring them back); dungeons with the same name and different ids need a label (difficulty or [1] [2], not decided); about 50 near-duplicate type names; check the dungeons shared by two events (Festival of the Autumn Moon / The Misty Bamboo Forest, Holiday Road / Challenge the Great Count).
- **Stats:** Alexander, Anima, Asura, Fenrir, Kokuryu, Phoenix, Delanbo, Bahamut 2★ have no published ATK / MAG; `table` stats (Japan, story included) not compared with Global; Dark Siren / Dark Ifrit DEF and Tetra Sylphid 3★ differ between sources. Monster names English only; 176 stages know only the last battle, 324 only the number of battles.
- **Story tab:** no dates, banners or wiki links; side stories (world 10) left out; 10 stages without a name.
- **Interface:** the "+N" of the search results is not clickable; touch targets 24-30 px; "Use in Builder" loses the monster when opened in a new tab.
- Pipeline: `tools/events/` (`fetch.mjs`, `events.mjs`, `monsters.mjs`, `icons.mjs`, `banners.mjs`; `check.mjs` tests the parsers; `events.mjs` before `monsters.mjs`, `banners.mjs` last). Game art (banners, portraits, tab icons) is not ours, copied with the owner's OK.
- `monstersAll.json` is shown by no page; `tools/events` reads it for absorbs and the permanent trials; edited by hand, no generator (see `ffbe-data-sources`, `references/monster-data.md`).

## To check on screen (owner)
- **Events:** sticky header, phone (monster blocks, empty type column), light theme, completed-stage checks, battle headings in the narrow column, Story tab, tab icons, "Choose an enemy in Events" / "Use in Builder".
- **Home menu:** order of the buttons; moogle bubble between 1101 and 1900 px.
- **My Units:** after a save import; long press on the TMR / STMR and copy pills on a phone (the item line stays inside the card; the EX raise button still moves the lowest copy).
- **Esper page:** board at 1340-1500 px (may need its own scroll); tab bar and layout widths differ under 1625 px.
- **Contribute page** (left out on purpose: highlighted Ko-fi button, repository link, footer).

## Support notes
- **Persistent login:** old logged-in users log in once. If Google returns no refresh token (409), the user removes the app at myaccount.google.com/permissions and retries.
