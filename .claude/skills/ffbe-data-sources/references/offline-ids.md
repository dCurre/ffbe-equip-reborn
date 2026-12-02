# FFBE Offline: ids and save import

Facts for the save import (checked 2026-12-01, v0.1.93). Open work is in `.claude/ROADMAP.md`.

## Ids
- Site ids never change; only verified or confirmed ids pass (effects are never compared); when Elvlin changes, change the translation.
- `public/ALL/gameIds.json` is written by `node tools/ids/sync.mjs campaign.json`; confirmations in `tools/ids/confirmed.json` (`"game id": "site id"`); refused ids in `.cache/ids/pending.json`.
- Matching a copy (Elvlin gives Japan items new ids `87…`, `88…`, `110000…`, `182…`): `QLfe23bu` of the game table with `sortId` of the site, then stats, name and the TMR / STMR of the unit (`9mu4boy7` / `C74EmZ1I` of `F_UNIT_MST`). Item skills are not in their columns (read `F_ABILITY_MST`); card condition categories: `GPUkhv72` of `F_UNIT_MST`.
- Six "[JP]" items added by hand to `data*.json` and `visionCards.json` (`870000002`, `870000005`, `870000008`, `871000002`, `873000001`, `883000028`): a new `mergeServers.js` run drops them.
- The 561 items once `access: "not released yet"` (datamined, released only in Japan) are `server: "JP"` since 2026-12-02 (that access dropped, `unknown` when nothing was left; `data.json` and `data_*.json`): a new `mergeServers.js` run brings the old access back.

## Kept refused
- 16 equipment and Minwu card `202000401` (the id is taken); Kaito, Godrea, Emperor Foo 7★ (`401008507`, `…607`, `…707`: other units on the site, needs code); 96 guest / NPC forms (`70…`, `199…`, `256…`); 31 Brave Shift forms (owner's choice).
- Do not confirm again `810000637`, `810000937`, `820005527`, `820006627`: the unit import refuses their targets (removed by the owner, 2026-12-01).
- Not on the site: Excalibur (FFI), Festival Cap+ / Robe+.

## Developers' wiki
- Page "Save file format" (clone of the GitHub wiki in `.cache/wiki`): update it when an import file changes. Its commented complete example and `full-save-example.json` (same data, valid JSON) change together.
- "Optional fields (not read yet)" (`source`, equipped items, teams, account data) is documented only. Slot `2` of `equipment` (empty in `campaign.json`, written as second hand) is not verified: the owner keeps the page as it is (2026-12-01), check it only if the site starts to read it.
- Ids: the page points to `public/ALL/importIds.json`, written by `import-ids.spec.ts` (after a change of the data or of `gameIds.json`, e.g. a `sync.mjs` run, delete it and run the tests).
