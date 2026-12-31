# T-1902 — A kill order against a beast in its cave sends them in one by one

**Source:** [play-test 70](../../reports/audits/2026-12-31-playtest-70.md), cost 1 · **Kind:** rule · **Severity:** high · **Size:** S to M · **Needs:** a measurement · **Status:** open

On Spring 21 of Year 1 two squads, two dwarves in one and one in the other, had the order to kill a cave crawler. One stood at his post, one was on a break, one was drinking. The first to arrive stood alone between two crawlers and bled to death. The other two died the next day in the same way. Three of seven dwarves, before the first goblin.

16 § Squads, Going together already has the first one wait for the others (`combat/muster.ts`). It did not help here, for two reasons to be read in the rule:

- He waits within the beast's own sight (`PERCEPTION_RADIUS`), and the wait is over when any foe goes for anybody. A crawler is awake and goes for him at once.
- Each squad waits for its own members. Two squads sent at one creature do not wait for each other.

**Proposal.** Against a cavern monster the squads gather before they set out: at the squad's post, else its barracks, else the door nearest to them on the way to the beast. All squads with the same creature first in their queue count as one party.

**Check:** an arena of three Novices with spears against two cave crawlers 30 steps off, one drinking and one on a break: dwarves dead a trial, today and with the change. The save is `out/t-playtest-70-saves/stormcrown-y1-spring16.deepholm`.
