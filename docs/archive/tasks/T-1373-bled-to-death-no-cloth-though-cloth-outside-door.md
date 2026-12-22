# T-1373 — "Bled to death: there was no bandage or cloth", with 5 cloth just outside the locked door

**Closed:** 2026-12-22, in 0411c6723.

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

## Decision

- **Three reasons, not two.** "Some cloth, but none a carer can reach" is told apart by the locks: `dressing_shut_out` while the locks hold the fortress in (the rule the shut-in lines use: a `hearth` alert with some door locked, or a `watchful` alert with a Lock on alert door still locked), with the work file's words; `dressing_out_of_reach` otherwise (cloth walled off, across water), whose words name no locked doors: "… is bleeding and no medic can reach the cloth: keep cloth in the hospital." and "… has bled to death: no medic could reach the cloth. Keep cloth in the hospital." Saying "outside the locked doors" with no door locked would be the same kind of wrong line the task fixes.
- **How "none a carer can reach" is known.** The `stop_bleeding` job blocked for a missing input (11's input search from where the carer works, inside the shelter under an alert) while 13's `countAvailable` finds bandages or cloth.
- **The alert.** `NoDressing` gains an optional `reason` (`dressing_shut_out` or `dressing_out_of_reach`) for these, raised once a wound in the same `noDressingAlerted`; the log picks `announce.dressing_shut_out` or `announce.dressing_out_of_reach` by it. Dwarves only: a tame animal's bleeding line is unchanged.
- **The Look Care line** said the same wrong thing ("no bandage or cloth … buy them"); it now says "Care: bleeding, and the cloth is outside the locked doors. [m] [1] opens them." or "…no medic can reach the cloth to bandage it.".
- **The hospital panel's "(N outside the hall)" is not added.** The death line, the alert and the Care line already say where the cloth is; a count needs a reachability search per hospital each draw for little more.
- **The death line** ends with "Keep cloth in the hospital." in both new forms, as the no-dressing line ends with what to do.

## Progress

- Done: reasons, alert, Care line, death lines, spec edits (17 § Player-facing behavior and Events, 24 § Announcements Shut in, event catalog, ui-keymap-and-screens.md strings), test `test/unit/health/t1373-dressing-shut-out.test.ts` (the shut-out and out-of-reach cases fail without the fix; the no-cloth case is the control).
- Screenshots (1920 × 1080): `out/t-trade-cloth-shots/03-alert-cloth-outside-locked-doors.png` (the alert, the cloth outside the locked door, Cloth 5 in the top bar), `04-death-line-cloth-outside.png` (the death line).
- World hashes and goldens unchanged: no sweep (only alerts, the Care line and the death line's reason change; `noDressingAlerted` is set in one more case and gates only the alert).
- CI run 51014383518 green on the merged head (e2e: 64 passed); closed.
