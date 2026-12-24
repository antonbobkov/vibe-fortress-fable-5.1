# T-1476 — Half of the land sites have no bat roost, so half of all forts never meet a bat

**Source:** play-test 31 (`reports/audits/2026-12-23-playtest-31.md`, finding 4) · **Severity:** minor (decide) — a new feature most players will not see · **Size:** S · **Needs:** a decision · **Status:** open; the owner has picked (see Decision)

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
