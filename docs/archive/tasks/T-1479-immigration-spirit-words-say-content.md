# T-1479 — The immigration lines say the hall must be Content; the bar is 55, the top of Fine

**Closed:** 2026-12-23, in b48ed3b66.

**Source:** play-test 32 (`reports/audits/2026-12-23-playtest-32.md`, finding 4) · **Severity:** minor — the panel and the log state a rule the game does not keep · **Size:** S · **Needs:** nothing · **Status:** open

## Why

Brightstair (`deep-7311-2` (20,53)), Winter 1 of Year 1, just after the kin wave came. The Population panel read:

> Hall spirit: Fine (55)
> Eligible: no · hall spirit below Content

The bar is `IMMIGRATION_SPIRIT_MIN` = 55 (21 § Tuning constants, "upper Fine tier"; F-14 lowered it from 65 in `7033620ac`), and Content is 65–84 (15 § Tiers). So a hall at Fine 55–64 is eligible while every line about the rule says it must be Content, and a hall at 54.6 shows "Fine (55)" beside "below Content". The words came before F-14 and were never moved:

- `ui.population.reason.spirit` and `ui.population.skip.spirit`: "hall spirit below Content";
- `announce.immigration_skipped.reason.spirit`: "No immigrants this season: hall spirit must be Content (now Fine)." (play-test 29 took this for the rule: "Fine reads as good enough. It is the rule.");
- 21 § Evaluation step 5's example and § Player-facing behavior's hint ("Immigrants come at the turn of the season when hall spirit is Content").

## What to do

Say the bar the game uses, from the constant, not a tier name: "hall spirit below 55 (now 54)", "No immigrants this season: hall spirit must reach 55 (now 54, Fine).", the hint "Immigrants come at the turn of the season when hall spirit is 55 or more". Round the shown value down (or show it to the unit the bar is checked at) so "55" never stands beside "below 55". Update the spec lines above with the strings.

## Spec

- `docs/02-systems/21-immigration.md` (§ Evaluation step 5, § Player-facing behavior hints).
- `docs/04-implementation/ui-screens/panels.md` (§ Population, the skip words).

## Tests

- `test/unit/ui/t709-panel-literals.test.ts`, `test/unit/immigration/t754-population-skip-words.test.ts`, `test/unit/ui/u01-noops.test.ts` expect the Content wording today; move them to the new words, and add a case at a spirit of 60 (Fine, eligible) that says nothing about the spirit.

## Decision

- The bar is said as its number, from `IMMIGRATION_SPIRIT_MIN`: the panel's "hall spirit below 55" (the figure stands two lines above it, so it is not said again), the log's "hall spirit must reach 55 (now 54, Fine)". The hint is a content text with 55 written in it; a test holds it to the constant.
- `ImmigrationSkipped` carries `spirit`, rounded down, when the reason is `spirit`: the hour's mood can move the spirit between the skip and its line.
- The Population panel rounds the hall spirit down. The Mood panel and the status bar's tooltip still round to the nearest (15's display, another task's files this week), so at 54.6 they say 55 where Population says 54.
