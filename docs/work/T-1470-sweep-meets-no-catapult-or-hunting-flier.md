# T-1470 — The sweep meets no catapult and no hunting flier

**Source:** the 2026-12-22 features check (t-features-1222-check): the twenty-seed sweep of master with the siege and flier watch (`test/perf/siege_flier_watch.ts`, run 51228222323) · **Severity:** minor (coverage) · **Size:** M · **Needs:** none · **Status:** open

## Why

Over the sweep's 80 seed-shifts the watch counted 66 ladders raised, 40 climbed, 24 pushed down and 12 dropped, but no catapult and no flier's dive. A catapult comes with a siege from Year 3 at schedule peril 4 (Year 4 at peril 3, 18 § Siege breakers), and the three-year sweep's sieges come in Year 2. The only fliers that came were cave bats (44, from roosts found); blood bats roost in cavern 2, which the three-year fortresses do not reach, and the crag eagle's biome rows are not the sweep maps'. So the paired verdict judges the ladders and nothing of the catapult or of a predator flier's dives over long play.

## What to do

A long probe that does, beside the sweep (not in its verdict): `test/perf/t_features_1222_saves.test.ts` can force a siege with ladders and a catapult on a played fortress (`SAVE_SIEGE_DAYS`), and saves and loads at each feature's first event; a seed on a mountain map, or a fortress that digs to cavern 2, would bring the hunters. Run it at perils 2 and 4 on Actions when a change touches 18's breakers or 08's fliers, and read the deaths, the walls broken and the dives. A sweep long enough for Year 3 sieges is the other way, at more than twice the cost.

## Decision

2026-12-22, t-features-1222-check: the check covered these by unit tests (two ladders at two places, catapult saves mid-throw, fliers on the wing), a local probe of soldiers and archers against crag eagles and blood bats, and one run of the probe (measure.yml 51238679020: `three-years-p4-1`, `p4-4`, `p2-7` and `p2-3` at shift 0, sieges forced on days 250 and 300): each siege's catapult was set and threw, ladders went up, were climbed and pushed down, and every load run beside the game at those moments played on equal. A standing probe is left open as above.
