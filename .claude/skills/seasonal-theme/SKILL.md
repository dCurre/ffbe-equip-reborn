---
name: seasonal-theme
description: Create or change a holiday theme of the site (Christmas, Halloween, Easter...) - owner's rules, files to touch, how to build the art, how to check. Use for any request about a seasonal theme, its colours, banner, sprites, decorations or home background.
---

# Seasonal themes

The Christmas and Halloween themes (`src/themes/christmas.css`, `halloween.css`, `public/img/<theme>/`) are the working examples: read it before writing a new one.

## Owner's rules
- Offered only in its period; default on the first visit of each season, then the user's choice stays.
- It must look like the holiday, not be a recolour: banner scene, hat on the logo, falling particles only where they make sense (snow yes; Halloween bats and leaves were removed), a "cap" (snow for Christmas) on the top edge of every card and table and above the chosen tab, home background from game art, one holiday unit sprite per page (units of the holiday events of the game: a fitting look alone is not enough).
- Home: the four parallax layers stay, the mouse movement must still work.
- Sprites: one different character per page, chosen by the unit **name** (holiday name or pun); a red palette or sparkles are not enough. Same character scale everywhere, few effects, in front of the decorations.
- Readability first: the banner is calm behind sprite and title; decorations never cover text.
- Rejected for Christmas: flat dark recolour, cranberry card headings, red accents on tabs, aurora home background, Xon, A.I. Katy, jugglers, Santa Onion Knight.
- Every theme defines the same CSS tokens in the same order, all used; colours only in `src/themes/`; a new decoration token is `none` in the other themes (the home layers keep their image URLs).

## Steps
1. **Propose first.** Show home background candidates and sprite candidates (one contact sheet each, in the scratchpad) and wait for the owner's choice.
2. **Code.** Add the theme to `THEMES` and `SEASONS` (`theme.ts`, first and last day as month * 100 + day): offer, default and banner folder follow. Tokens are neutral (`--falling`, `--cap`, `--cap-tab`, `--logo-hat`, `--garland`; wrapper `.cap-top`).
3. **Files to touch:** `theme.ts` + `.spec.ts` (tests use a fake date), `src/app/strings/en.ts` (label and the privacy text that lists the themes), `src/themes/*.css`, `src/styles.css` (import), `public/img/<theme>/`, roadmap.
   - Art file names must differ between themes (the build flattens them into `media/`: two `scene.svg` break the tests).
   - `--garland` takes images only (`background-image`): a shorthand with position or size silently shows nothing.
   - Checking another date in Chrome: override `Date` with the `initScript` of `navigate_page`, in an isolated context; a dev-server reload drops it.
4. **Check:** `npx ng test --watch=false`; then every page in Chrome (allowed for themes when the owner says the local server is up): all 10 banners, home on desktop and narrow with mouse movement, cards, tables, tab rows, the other themes unchanged.

- Parallax: a floor or sheet strip stretched into the 130px front layer looks squashed and slides over the back picture: draw a front silhouette at its shown size, or move the whole picture; check it on screen with the pointer at both ends.

## Art
- **Home background:** `battle_bg/battle_bg_<n>_01.jpg` of the asset dump (skill `ffbe-data-sources`); the `.png` with the same number is its sprite sheet with separate layers. Christmas used 0098, cut in `home-sky.jpg`, `home-village.png`, `home-front.png`, `home-fixed.jpg`; the layer position rules are at the end of `christmas.css`.
- A small background (some are about 690px wide) is soft on a large screen: with the owner's OK, enlarge it 4x with Real-ESRGAN (`realesrgan-ncnn-vulkan -n realesrgan-x4plus`, release v0.2.5.0 of `xinntao/Real-ESRGAN`, run from the scratchpad) and save at 1920px; done for Halloween.
- **Banner scene, hat, particles, caps:** small hand-made SVGs (`scene.svg`, `hat.svg`, `snow*.svg`). The scene band starts at y=29 like the normal banner (else the header looks taller), darkened on the left under the title; 4800px wide, the second half a mirrored `<use>` of the first (very wide screens).
- **Sprites:** from `public/img/units/unit_ills_<unit id>.png`, the same native box for all, so they come out at the same size (needs Pillow; run with `python -I`, from the repo root):

```python
from PIL import Image
W, H = 74, 66  # native pixels, the same for every character
UNITS = {'Rain': (100028607, 47, 74)}  # banner name: unit id, horizontal centre of the character, its feet

for name, (uid, cx, feet) in UNITS.items():
    im = Image.open(f'public/img/units/unit_ills_{uid}.png').convert('RGBA')
    im.putalpha(im.getchannel('A').point(lambda a: a if a > 150 else 0))  # drops the faint glow
    box = Image.new('RGBA', (W, H))
    box.paste(im, (W // 2 - cx, H - feet))
    big = box.resize((W * 8, H * 8), Image.NEAREST)  # sharp pixels, then smoothed down
    big.resize((round(W * 220 / H), 220), Image.LANCZOS).save(f'public/img/<theme>/banner-{name}.png', optimize=True)
```

A mount or a wide pose may need its own crop (first-rarity sprites have fewer effects); remove loose sparkles and fade hard side edges, then look at all ten side by side.
