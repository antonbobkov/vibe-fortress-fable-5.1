# T-1373 — "Bled to death: there was no bandage or cloth", with 5 cloth just outside the locked door

**Source:** play-test 27 (`reports/audits/2026-12-19-playtest-27.md`, finding 4) · **Severity:** major (a death with a wrong reason) · **Size:** S · **Needs:** — · **Status:** open

## Why

The default start (seed `deep-327-1`), Autumn 21, Year 1. Two Hillfolk bandits came. I raised the Hearth alert, which locks the door round the stair landing.

- Inga Hearthgate was wounded in the fight. She was carried to Bed #2 (61,55, z24), inside the locked door, and died there: "Inga Hearthgate bled to death: there was no bandage or cloth."
- The top bar said Cloth 5. Four lay in the wagon's chest (49,53, z27) and one lay loose (50,48, z28). Both were outside the locked door.
- `untreatedReason` (`src/systems/health/tick.ts`) gives `no_dressing` when the `stop_bleeding` job is blocked for a missing input. It does the same when no cloth "is available". Cloth behind a locked door counts as missing, and the line then tells the player to buy or weave cloth they already have.

Food and drink have the right line for this: "The food is outside the locked doors: … [m] [1] opens them; food kept inside the hall keeps them eating." (`announce.shut_in.hunger`). Dressings have no such line.

T-1367 is a different cause of the same wrong line: a stale job holding the wagon's linen in the played fixture. Here no stale job was involved. The cloth was there but out of reach.

## What to do

- Split the reason: `no_dressing` when the fortress has no cloth or bandage at all, and `dressing_shut_out` when it has some, but none a carer can reach. The death line and the alert then read "… bled to death: the cloth was outside the locked doors." and "{dwarf} is bleeding and the cloth is outside the locked doors: [m] [1] opens them; keep cloth in the hospital."
- The hospital panel already counts "Cloth 0/10". It could add "(5 outside the hall)".

## Spec

- `docs/02-systems/17-health-and-medicine.md` (§ Treatment, untreated reasons).
- `docs/02-systems/24-ui-and-input.md` (the shut-in lines, `announce.shut_in.*`).

## Tests

- A system test: a bleeding dwarf behind a locked door, with cloth outside it, gets the shut-out reason; with no cloth anywhere, `no_dressing`.
