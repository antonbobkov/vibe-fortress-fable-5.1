# T-1754 — One level decides how far water runs, and nothing says so

**Closed:** 2026-12-26.

**Source:** [play-test 54](../../../reports/audits/2026-12-26-playtest-54.md), finding 2 · **Kind:** words · **Severity:** high for a player who builds, nothing for the rest · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

I dug a gallery from the sea to the hall on the level of the water, as anybody would. The water came some twenty tiles in, thinner and thinner, and stood still for days. Its levels from x 5 to x 40, the sea included: `666666666554444343333332111110000000` (`p05-water-stops`). Beyond it lay a shaft, open, and the last tile of water, 1/7, did not go down it. Look says "Water 1/7". I cut steps in the floor, dug a cistern, lost a dwarf, and had a fall that runs for six hours and takes days to fill again.

When I had finished I dug a second tunnel **one level below the sea**, 31 tiles long. A day after the breakthrough it stood full to its end, 7/7 on every tile (`p32-low-tunnel`, and the picture in the report).

The rule is a good one. It is the whole of the art, and I had to read the code to learn it.

## Cause

- 04 § The four movement rules: spreading leaves one less on each tile, and equalizing has a budget (`FLUID_EQUALIZE_BUDGET`). A film of 1 never enters an empty tile, an open shaft included. The sideways push of T-688 needs a tile of the body above the tunnel's level.
- 04 § Player-facing behavior lists what "the hints mention": channels, floodgates, "water rises to the level of its source". **There are no such hints.** `src/content/hints.json` speaks of channels only for magma and for the drawbridge.
- Help › Later has metal, caverns and shutting the hall (`src/ui/strings.ts:3063`). It has nothing on water, levers or animals.
- Floodgate, lever, pressure plate and hatch show a price in Build and no word on what they do. There is a note for a fortification and none for these.

## What to do (own pick)

1. **Help › Later, "Water":**
   > Water runs along a level for some twenty tiles and stops.
   > Dig the tunnel a level below the water and it runs full to its end, and rises again as high as it began.
   > Close it with a floodgate on a lever, before you let the water in.
2. **A hint** when the first channel or dig is marked that lets water in (`letsWaterIn`, `src/ui/panels/designate.ts:124`): the second line of these.
3. **Look** on a tile of still water of 1 or 2 that has a source further up: "It has run as far as it will on this level."
4. **Notes in Build**, one line each:
   - Floodgate: "Shut, it holds water back. Link a lever [i] to open it."
   - Lever: "Moves what is linked to it. Each link takes a mechanism."
   - Pressure plate: "Moves what is linked to it when trodden on, or when water stands on it: Look [k] sets by whom."
   - Hatch: "Lies over a stair or a shaft. Locked, nothing passes."
5. Optional, a rule and not a word: a film of 1 beside an open shaft goes down it.

## Done when

A player who reads Help digs the low tunnel first. Every row of Build › Mechanisms says what the thing is for.
