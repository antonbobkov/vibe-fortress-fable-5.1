# T-1311 — The Wildwood's "We do not care for wooden things" comes after the −20, not before

**Closed:** 2026-12-17, in b6b709413.

**Source:** play-test 22 (`reports/audits/2026-12-17-playtest-22.md`, finding 2) · **Size:** S · **Needs:** — · **Status:** open

## Why

Autumn 5, Year 2: the Wildwood's caravan had 125 bone arrows for 18 ☼ and my hunter had none, so I put 10 willow logs at the depot (all I could spare, valued 4 ☼) and marked 20 arrows. While I marked them the verdict line said "Not enough. Add 1 ☼ of goods." Nothing on the logs' row or the verdict said the elves hate wood. I pressed Enter: refused, and the line turned to "We do not care for wooden things." with Reputation +0 → −20 in the title (`reports/audits/2026-12-17-playtest-22/wildwood-wood-offence.webp`), and ten log lines "Our standing with the Wildwood has fallen: they were offered wooden goods. x10". A quarter of the way to a ban (−50) for four marks of firewood, on a refused offer.

The rule (20 § Selling disliked items: −2 per wooden item offered, also when refused) is fine and funny. The warning comes too late: the sim sets `woodWarning` only on an offer, while `trade-session.md` says the line shows "once when any wooden item is selected" and its wireframe has a "Wood goods offered: none" line.

## What to do

- As soon as a wooden good is marked for the Wildwood, the verdict line says "We do not care for wooden things." (before Enter), and the row is marked "they dislike wood".
- The "Wood goods offered: N" line of the wireframe, or drop it from the wireframe.

## Spec

- `docs/04-implementation/ui-screens/trade-session.md` (already says so; check the wording); `docs/02-systems/20-trade-and-caravans.md` § Selling disliked items (the warning is on marking, the penalty on offering).

## Tests

- A UI unit test: marking a log on the Wildwood's session shows `ui.trade.verdict.wooden` before any offer; reputation unchanged until Enter.

## Progress

- 2026-12-17: new reader `trade.dislikes(civ, itemId)` (the sim's own rule, wood or a wand to the Wildwood). A disliked good of ours says "they dislike wood" beside its quantity, marked or not; while one is marked the verdict starts "We do not care for wooden things." The reputation still falls only on the offer. "Wood goods offered: none" dropped from the wireframe. Test: `test/unit/ui/t1311-trade-session-words.test.ts`.
