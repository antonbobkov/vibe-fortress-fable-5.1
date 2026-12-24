# T-1543 — An idea can ask for a material the hall can never get

**Source:** play-test 35 (`reports/audits/2026-12-24-playtest-35.md`, finding 2) · **Severity:** major — a year of waiting that no act of the player could end, with a remedy that was false · **Size:** M · **Needs:** nothing · **Status:** open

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
