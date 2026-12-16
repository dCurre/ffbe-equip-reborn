# Deliberate choices

Things that look unfinished but are wanted: do not "fix" them without asking the owner.

## Pages
- **Privacy** (owner, 2026-12-01): no site header, the footer stays; the only contact is GitHub (Contribute page), no email.
- **Events:** the dungeons and stages are tabs, no dropdown (owner's choice); a dense look; by the owner's choice no monster abilities and no "immune to gravity", only "Vulnerable to gravity". "Use in Builder" passes the enemy in the link (`?enemy=<stage>.<place>`, removed once used). Oldest events first (the owner does not want newest first as default); the order chosen is remembered in `localStorage`, search, type and series are in the link. Small touch targets (tabs, close, found names, 24–30 px) are fine for the owner.
- **Story tab:** no filters, no sorting; the search text stays when the tab changes.
- **Home menu:** rows 1-2-3-2 on desktop (the owner likes this shape), buttons in the order of the header menu; up to 1100 px a grid of two columns (one up to 730 px). The buttons stay within 1600 px and the menu stops growing in height at 1920 px.
- **Contribute:** no highlighted Ko-fi button, no repository link in the first panel.
- **Builder old values** (owner, 2026-12-14): a menu looking like the Maximize select, "Old values: N of M", with Select all / Unselect all and each entry with what changed (current / legacy); not chips nor switches beside each skill or item.
- **Builder:** the Chain Mastery buff input of the unit is left out (it did nothing in the old site either). The monster list was replaced by "Choose an enemy in Events"; the Builder stays alive while the Events page is open (`KeepBuilder`). Lower rarities (owner, 2026-12-02): one list entry per rarity ("Chizuru 6★ ", "Chizuru 5★", "Chizuru 4★"), id suffix `-<rarity>`; with "owned only" every entry needs a copy of exactly that rarity (NV+ counts as NV); a save without the copies by rarity has them all at the base rarity. Level (owner, 2026-12-02): every unit has the level menu, 1 to the top of its rarity up to 6★ (15/30/40/60/80/100, starts at the top), 101–120 (130 NV+) for 7★/NV as before; below the top the stats follow the game curve and the passives, enhancements and skills of that rarity learned at a higher level are off.
- **Inventory cards** (owner, 2026-12-01): the picture on the left, beside it name and stats over the stepper with the enhancement and level buttons at the bottom right (compact), no TMR farmed button, unlike the old site (it repeats the one of My Units); a tap on the card does nothing (only the buttons change the inventory).
- **Expeditions** (owner, 2026-12-01): no "exclude from expeditions" button and no expedition formulas in the Custom Goal presets. The `excludeFromExpeditions` list of old saves stays in the file, unused; old links with the expedition item source still open as "owned".
- **My Inventory page** (2026-12-01): up to 600 px the filters are closed behind a "Filters" button; the on/off filters are chips under "Show" (`shared/styles/filter-panel.css`, also My Units); as wide as My Units on large screens; tab (not Tools) and filters are remembered in the browser, the search is not.
- **Units cards:** the EX raise button takes the NV copy with the lowest EX level; "−" takes the lowest rarity first.
- **Rarity filter (My Units, Unit Search):** max NV leaves out the NV+ units (only NV+ shows them); base/max choices with no unit are disabled.
- **Unit Search layout** (owner, 2026-12-01): the chaining filter is on the Attack tab, the options of a filter are under its choices, on a phone a bottom bar switches filters and results; "Unselect all" and "Clear all" are buttons (also in the Encyclopedia).
- **Unit Search new look** (owner, 2026-12-01): a list of units with the matched values in columns and the detail of one beside it; no coloured box behind the unit pictures; a missing picture shows the placeholder for now. Approved 2026-12-02: it is `/unitSearch`; a skill's other effects and lower upgrades open with one link under it; resistances are grouped by value like the killers.
- **Unit Search, "Only owned rarity"** (owner, 2026-12-16): under "Only owned", a unit is searched and shown with the skills, values and LB of the highest rarity owned (search data rebuilt from its skills in `form-search-data.ts`); the enhancement levels the save does not have are not searched and their buttons are disabled.
- **NV and NV+** are grades like 5★–7★ sharing the EX levels: every copy has a grade and a level (one row of pills per grade). At the same level a plain NV goes first (raise, "−"). Saves that only know how many are NV+ give them the highest levels (`nvPlusEx`). In the rarity tab the units that reach NV+ have their own heading above NV; no NVA unit reaches NV+.
- **My Units "Owned" filter:** off the first time, then as the user left it (`localStorage`); a shared collection opens with it on and saves nothing.
- **My Units statistics:** only base rarity rows (NV with the NV+ units, 5★, 4★, 3★), each unit once, owned in any form, no copies count; labelled "By base rarity" ("Base" on a phone). No 7★ / NVA / NV+ rows.
- **My Units trust:** the TMR / STMR pills show copies unlocked / owned, from the unit and never from the inventory (a new copy is to farm, a 7★ counts one); removing a copy takes out only the items of the unlocked copies lost; the edit dialog still shows the items owned and writes only a quantity the user changed.
- **Save import:** the TMR / STMR progress and the favourites of a save replace the ones of the site; a section missing from a save keeps the data of the site; the LB level is not wanted.
- **Save import, not wanted (owner, 2026-12-01):** equipped items, materia and vision cards, saved teams, stat pots. FFBE Offline cannot export the save (owner), so the users' wiki has no export steps and Units, Inventory and Data import have no links to them.
- **Japanese names:** the JP-only units show their English name; the Japanese ones are searchable, never shown (owner's choice).

## Header
- The ten tabs need about 1210 px: smaller (15 px) from 1024 to 1279 px, menu from the logo up to 1023 px (owner's choice over smaller tabs down to 769 px).
- Theme and languages stay visible above the banner at every width (in the phone menu the language was hard to find); the inventory recap comes before the login button, which sits in the corner; both right edges follow the page content.

## Themes
- Switching a theme is only a switch of variables: every file of `src/themes/` defines the same ones, and holds only colours (plus `color-scheme` and the banner picture). No `data-theme` rules in components, no theme conditions in the code.
- Tokens are merged by meaning (`--color-on-accent`, `-danger`, `-primary`, `-neutral`, `-neutral-light`), not just because two values are equal today; game colours, `--color-image-*` and near-identical shades stay apart.

## Differences from the old site
Intended: negative goal resists are ignored; no Export for Battle; the item of the slot being replaced does not count for the dual wield (`openSlot`); `noFallthroughCasesInSwitch` is off (`tree-comparator.ts`). The old site is in the history: `git show 0e9eee65d:static/<file>`.

## Code
- **LB levels** (owner, 2026-12-14): every level is imported from the datamines, never interpolated between minimum and maximum (wrong for about one LB in six).
- **UI strings** are in `src/app/strings/en.ts` (a sentence with values is a function). Kept in the code on purpose: the tooltips of `icon-map.ts`, `custom-goal-presets.ts`, names of the game (Espers, stat codes, banner characters), the formula examples of the custom goal dialog, the headers and file names of the CSV exports, the month names of `release-date.ts` (they read the data), developer errors.
- **Types** (owner, 2026-12-01): `noImplicitAny` is on; the data files are checked against the types by `src/app/data-files.spec.ts`, and the deploy runs both test suites before the build.
- **Dual wield hand order** (owner, 2026-12-10): with two weapons of the same variance the hands stay as they are; the old ATK tie-break (swap when the right hand has more ATK) never applied and is removed, because applied it lowers the LBs (golden: up to 6.6%). To revisit only with an in-game check.
- **Duplicated code** left on purpose (jscpd, small blocks): the results column markup of Encyclopedia/Unit Search, the `clearSearch` handler of Inventory/Units, small blocks in `item-picker`/`encyclopedia`, `unit-search-model`, `data-import`/`units`. Recheck: `npx jscpd src --ignore "**/*.spec.ts,**/strings/**"`.
- **Test goldens:** regenerate only with `npm run test:golden:update`; the reduced-pool goldens don't prove global optimality.

## Footer
- Rendered once in `app.html`. Left aligned on the page background: name (no "Fan Project" badge: not professional), disclaimer (owner, 2026-12-01: no credits sentence here, they stay in README, LICENSE and `package.json`); GitHub and Support as framed buttons, then a separator and the quiet links (Report an issue, Privacy), without new-window icons.
