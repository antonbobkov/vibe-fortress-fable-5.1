# T-1244 — The site panel says a site "lacks" wood or stone it plainly has

**Closed:** 2026-12-15, in c840beb5e.

**Source:** play-test 14 (`reports/audits/2026-12-15-playtest-14.md`, finding 5; also noted in play-test 13 for Sedgerun) · **Size:** S · **Needs:** — · **Status:** open

## Why

On the world map, the site summary's last row contradicts the rows above it:

- **Sunkenpool** (wetland): "Stone: igneous: rhyolite, andesite and 4 more", and "This site has: … basalt", over "This site lacks: stone, flux stone" in the alert colour (`reports/audits/2026-12-15-playtest-14/site-lacks-stone.webp`).
- **Greenreach** (grassland): "Trees: about 369: ash, oak", over "This site lacks: wood, sand, flux stone" (`site-lacks-wood.webp`).
- **Sedgerun** in play-test 13: "Stone: sedimentary…" and "lacks: stone".

By the spec this is right. The lacks are the union of the biome's, geology's and traits' signature lacks, less the has (02 § What a site has and lacks). It is the list of what caravans sell at the scarcity price. But the row reads as "this site has none". It is in the same alert colour as the missing essentials, which really are missing ("No water on the surface…"). A player choosing a site cannot tell a site with no stone from one where stone is merely deep or dear. At Sunkenpool, where the soil is 4 levels deep, the hall really did have Stone 0 for most of the year. So the line was half right, for a reason it did not give.

## What to do

- Say what the list means: "Scarce here (dear from caravans): stone, flux stone".
- Or leave out a class the Stone, Trees or Soil row shows the site has, and keep it for the price only.
- Where the reason is real and simple, give it, as the essentials do: "stone: under 4 levels of soil", "wood: few trees (369)".
- Keep the essentials (no soil, no trees, no water, frostbite) as they are. They are first and in the alert colour for good reason. Consider showing the scarce list in the normal colour.

## Spec

- `docs/02-systems/02-embark-and-loadout.md` § What a site has and lacks and the site summary's rows table: the row's label and colour.
- 20 § The scarcity price is unchanged.

## Tests

- A world-map UI test on a wetland site with igneous stone: the summary does not say "lacks: stone" while its Stone row names stones; or it says "Scarce here".
- The existing scarcity-price tests are unchanged.

## Decision

- The row reads "Scarce here (dear from caravans): stone, flux stone." (`ui.site.scarce`, replacing `ui.site.lacks`), in the text colour, as "This site has:" is. The alert colour stays with the missing essentials.
- The list itself is unchanged, so the scarcity price is too. No per-good reason ("under 4 levels of soil"): it would need new rules, and the label already explains the list.
- Spec: 02 § Site summary (the rows table) and § What a site has and lacks; 24 § Screens; `menus-and-world.md` § World map.
- Moved: the `m8-screens` render golden's world map frame shows the new label.
