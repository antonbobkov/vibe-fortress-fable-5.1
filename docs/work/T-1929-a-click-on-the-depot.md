# T-1929 — A click on the depot opens everything but the depot

**Source:** [play-test 73](../../reports/audits/2026-12-31-playtest-73.md) · **Kind:** fault · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What happens

Before a caravan comes, a click on the depot opens its panel, with the keys that send goods. While the caravan stands on it, the same click opens a list of forty lines of the merchants' goods. `[m]`, the depot's key for moving goods, then opens the Military panel; one must press `[1]` first. Once a log lay on the depot, and the click showed the log alone. `[c]` and then `[d]` always works, but the days of a caravan are the days one clicks there.

## What could be done

A click on a tile of a built depot opens the depot, whatever stands or lies on it. The goods and the merchants stay a key away, as they are for other buildings with things on them.

## Done when

A test clicks a depot with a caravan's goods, a merchant and a log on its tiles, and the depot's panel opens each time and takes `[m]`.
