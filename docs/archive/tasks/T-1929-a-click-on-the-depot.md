# T-1929 — A click on the depot opens everything but the depot

**Closed:** 2027-01-01.

**Source:** [play-test 73](../../../reports/audits/2026-12-31-playtest-73.md) · **Kind:** fault · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** done

## What happens

Before a caravan comes, a click on the depot opens its panel, with the keys that send goods. While the caravan stands on it, the same click opens a list of forty lines of the merchants' goods. `[m]`, the depot's key for moving goods, then opens the Military panel; one must press `[1]` first. Once a log lay on the depot, and the click showed the log alone. `[c]` and then `[d]` always works, but the days of a caravan are the days one clicks there.

## What could be done

A click on a tile of a built depot opens the depot, whatever stands or lies on it. The goods and the merchants stay a key away, as they are for other buildings with things on them.

## Done when

A test clicks a depot with a caravan's goods, a merchant and a log on its tiles, and the depot's panel opens each time and takes `[m]`.

## Built

A left click on any tile of a built depot opens the depot, whatever stands or lies on it, and `[m]` moves goods there. A right click lists what is on the tile, the depot first (14, 24 § Inspection; `clickRung` in `src/ui/panels/look.ts`).

## Other buildings

- **The same fault, mended in the same place:** traps, and a floodgate that stands open. Loose goods on them took the click.
- **No fault:** workshops, doors, hatches, levers and pressure plates open over goods already. A dwarf on a workshop's tile opens the dwarf, as meant: the shop's other tiles open the shop.
- **Nothing can lie there:** coffins and slabs.
- **Left as the rules say:** on beds, tables, chairs, wells, bridges and the wagon, what lies on top comes first.
