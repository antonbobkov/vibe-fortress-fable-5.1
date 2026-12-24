# T-1476 — Half of the land sites have no bat roost, so half of all forts never meet a bat

**Closed:** 2026-12-24.

**Source:** play-test 31 (`reports/audits/2026-12-23-playtest-31.md`, finding 4) · **Severity:** minor (decide) — a new feature most players will not see · **Size:** S · **Needs:** a decision · **Status:** done on the branch

## Why

My first fort, Pinegate at Goldendown (`deep-5225-1` (25,19), cold steppe, Fungal Depths), had no roost at all (08's `roosts` empty), so no bat could come in its whole life. I then generated the local maps of 121 land sites of the same world (every twelfth region that is not ocean or glacier; `out/pt31/roosts.mjs`, a read-only probe through `generateLocalMap`):

| Roosts on the map | Sites |
|---|---|
| none | 59 (49%) |
| 1 | 39 |
| 2 | 15 |
| 3 or more | 8 |

About one site in six has a roost in cavern 2, the only place blood bats live. 03's stage 6 places roosts at `ROOST_PERMILLE` (1 in 1000 of the candidate tiles: a floor with open air above and natural wall above that), doubled by `fungal_depths` (Goldendown has the trait and still had none). The site screen says nothing either way, so a player cannot choose a site for its bats.

## What to do

Decide:

- **A. At least one roost in cavern 1 on every map** (the best candidate by the existing hash), more at the permille. Pro: every fort can meet the bats; the note "Bats. Hundreds of them." comes in most games. Con: one more fixed thing per map.
- **B. Raise `ROOST_PERMILLE` to 2–3.** Pro: one number. Con: still a coin toss on small caverns; more roosts on big ones.
- **C. Keep it rare, and say so on the site screen** ("Bat roosts: 2, one in the second cavern"). Pro: a reason to pick a site. Con: half the forts still have none.

My pick: **A**, plus C's line on the site screen.

## Spec

- `docs/02-systems/03-terrain-and-mining.md` (stage 6: bat roosts, `ROOST_PERMILLE`).
- `docs/02-systems/08-animals-and-domestication.md` (§ Bat roosts, § Fliers).
- `docs/02-systems/02-embark-and-loadout.md` (the site screen's lines), if C.

## Tests

- A generation test over a fixed set of seeds: every map has a roost in cavern 1 (A), the counts per map stay within a band.

## Decision

**Owner, 2026-12-24:** C: roosts stay as rare as they are, and the site screen says how many a site has.

## What was done

Roosts are placed as before. The world map's region panel, which is the site screen, has a Bats row after Wildlife: "no roosts", "1 roost, in the first cavern", "3 roosts, 1 in the second cavern".

**The number and its cost.** A roost is known only from the site's whole local map (a later stage may put a tree or a vault on it), and that map takes about half a second. So generation hands back piece by piece (`localStages`, the same code an embark runs), and once the cursor has rested on a site for 300 ms the world map takes a piece a frame. A piece is 10 to 60 ms on a loaded machine, and there are 26. Until it is done the row says "looking for roosts...". What was found is kept while the world map is open.

**What counts.** The roosts that still stand on the finished map, ruins included, and that a colony comes to.

**Seen on the way, not changed.** A roost whose floor lies just under its cavern's band (z 17 or z 10; about four in ten of those on 34 sites) never gets a colony, since 08 reads the cavern from the floor's level: it drops guano and has its note, but no bat. The row leaves those out. Were 08 to read the level of the air above the floor, more sites would have bats, and the row would have to count them.

## Done when

- [x] The site screen says how many roosts a site has, as its local map has them, and no guess before.
- [x] Moving the cursor over the world map starts nothing until it rests.
