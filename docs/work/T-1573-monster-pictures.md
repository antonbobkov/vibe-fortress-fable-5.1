# T-1573 — Pictures of the new animals and great beasts in graphical mode

**Source:** owner, 2026-12-24: implement [more monsters, detailed](../../reports/designs/2026-12-24-more-monsters-detailed.html) · **Size:** M · **Needs:** T-1566, T-1567 · **Status:** open

Part of [T-1564](T-1564-more-monsters.md); the design page holds the detail, and its section numbers are used here.

## What to do

Thirty pictures (§ 11), in the manner T-1567 picks. Each creature has its fallback until then, so nothing waits for this.

## Done when

Every new creature has a picture of its own.

## Progress

2026-12-24, on `t-monster-pictures`. **Not finished; the file stays open.**

- **Done: every picture.** The 22 animals, the hill giant (with its meal sitting down) and the other seven great beasts, `item:giant_knuckle`, and the things of [T-1567](../archive/tasks/T-1567-monster-mockups.md): `building:beaver_dam`, `building:troll_statue`, `building:troll_boulders`, `mark:nest`, `mark:eyes`, `mark:above`. Nothing of the thirty is still to draw.
- **To turn a picture on:** add the row with the same id in `creatures.json` (or `buildings.json`); the atlas finds it by its key. A picture without a row is packed and never asked for. Seventeen wait so: aurochs, musk_ox, beaver, otter, warg, ice_bear, saiga, nosehorn, troop_monkey, cave_cricket; iron_boar, hoard_drake, rime_wyrm, roc, dawn_troll, black_hound, old_root. `dawn_troll` and `old_root` are drawn in `creatures-monsters.ts`: when their rows come with the plan `humanoid`, `t-951` has to look for them there.
- **Still to do: how the map shows them** (T-1567, items 4 to 7), on the local branch `t-monster-marks`, cut from `e2efe0fbd`: the great beast's wide ring, white on red in glyphs, its meal and sleep on the map; the red mark under one on a level above; the eyes; the nest; rats beside goods; their hover and Look lines. The code and one small test pass; the specs (23, 08, 24), the rest of the checks and the goldens are to do. Until it is merged a great beast has the ring of any other foe, and the hill giant does not sit.
- Atlas: six pages, one more than before. Building it takes about a sixth longer in Node; the browser's time is not measured.
- Sweep: skipped (light-testing week).
