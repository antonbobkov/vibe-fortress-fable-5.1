# T-1296 — "The raid is gone: lower the alert" while a Gloam raid is due tomorrow

**Closed:** 2026-12-16, in 740230814.

**Source:** play-test 20 (`reports/audits/2026-12-16-playtest-20.md`, finding 3) · **Size:** S · **Needs:** — · **Status:** open

## Why

On Day 12 of Autumn, Year 1 at Goldstair, two things came the same hour:

- Hillfolk bandits from the north;
- the warning of a Gloam raid: Threats said "Coming: a band of Gloam from the south, tomorrow." (`reports/audits/2026-12-16-playtest-20/threats-raid-coming.webp`).

I raised the Hearth alert. The corridor's traps and the crossbowman broke the bandits within hours ("2 raiders fled, 1 fell"). At once the alert line said "The raid is gone: [m] [1] lowers the alert." (`raid-gone-alert.webp`). The Gloam came the next morning. A player who did as the line said would have opened every Lock on alert door to a band of ten.

18 § "The alert can come down" fires the line when "no other threat party but a thief's is left on the map". It does not look at the parties a `ThreatWarning` has announced that have not arrived (`threats.coming()`).

## What to do

- Don't say the alert can come down while `threats.coming()` holds a raid or siege. Instead, say: "The bandits are gone. A band of Gloam comes from the south tomorrow: keep the alert."
- When the announced party arrives and then leaves, the line comes as now.

## Spec

- `docs/02-systems/18-threats-monsters-and-raids.md` § "The alert can come down": add "and no announced party is still to come", plus the other line.

## Tests

- A unit test: a bandit party ends under the Hearth alert while a raid warning is pending. No `announce.raid_gone`; the "keep the alert" line comes instead.
