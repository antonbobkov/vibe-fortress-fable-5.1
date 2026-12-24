# T-1543 — An idea can ask for a material the hall can never get

**Closed:** 2026-12-24.

**Source:** play-test 35 (`reports/audits/2026-12-24-playtest-35.md`, finding 2) · **Severity:** major — a year of waiting that no act of the player could end, with a remedy that was false · **Size:** M · **Needs:** nothing · **Status:** done

## What was seen

Summer 1, Year 1, on a tundra: "Mette Boarspark is inspired: Shaleheart, a maple crossbow." I said yes. The page said what was missing, 2 maple logs, and its step was "From felling trees". No maple grows on that map. No caravan brings maple logs as such: the requests editor does not offer maple for logs with any of the three peoples (Wildwood sells maple *arrows*). The idea stood for a year, warned that it would fade, and went on Autumn 9, Year 2: "Mette Boarspark has let Shaleheart go: the hall never had what it needs. It was a good one." The farewell is lovely. The wait was hopeless from the first day and nothing said so.

The rule draws the material from the type's row or the maker's liking, whether the hall has it or not (10 § Inspiration). That is good when it sends the player to seek something. Here there was nothing to seek.

## What to do

Proposal, in two parts:
1. **The draw.** Leave out a material that can come from nowhere: not in the fortress, no tree or seam of it on the map (generated or growing in the biome), no recipe that makes it, and on no people's list of goods. If the maker's liking falls out so, the row's own draw follows.
2. **The page's step.** "From felling trees" only when such a tree can stand on this map. For a wood only a caravan brings, "The Hillfolk bring it: ask for it in [c]".

Do not touch how often ideas come or what they are worth.

## Spec

10 § Inspiration (the offer's material); `ui-screens/panels.md` § Units, Inspirations (the steps).

## Tests

A tundra map and a maker who likes maple: over many draws no maple; on a temperate map maple still comes. The step for a wood that only a caravan sells names the people.

## Decision

Both parts built (`src/systems/dwarves/reach.ts`, `src/ui/input-step.ts`). What differs from the proposal, and why:

- **Every named part** is tested, not only the material: the recipe's other inputs (a wand's gem), the heart (a gold or lead bar), the dwarf's own. A heart that cannot come becomes one cut gem, the rule's own fallback; the dwarf's own is the next liked material that can come.
- **What beasts give always counts**: every map has its three caverns, so nothing a beast gives is out of reach.
- **Seams** are looked for in the map's natural walls, unseen ones too, at most once a landed idea and only when neither the hall nor a caravan answers. The page never reads the map: its words come from the site's biome and the caravans' lists alone, so they tell nothing about what lies unseen. That an idea asks for gold does say that gold can be had somewhere; accepted.
- **"From the Wildwood: ask for it in [c]"** instead of "The Wildwood bring it": the same words must fit inside an order's brackets.
- **The peoples are named for other goods too** (silver bars, marble) beside the recipe or the mine, since the page cannot say that no seam is here.
- **Scale shirts and skirts** were drawn in the material `shell`, which no beast gives (a cave crab gives `cave_crab_shell`, a crawler `chitin`), so every such idea was hopeless on every map. The row now lists those two, and the line asks for shell alone, not "shell, bones or horn".
- An idea already held in an old save stays; its page says that nothing brings it.
