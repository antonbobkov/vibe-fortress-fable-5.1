# T-1776 — The tale of a raid is the last line of a panel, and nobody says that it is there

**Closed:** 2026-12-26.

**Source:** [play-test 56](../../../reports/audits/2026-12-26-playtest-56.md), finding 5 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

When a party is home, the whole raid can be watched again, by torchlight, inside the place they went to. It is the most impressive thing in the game. I found it by chance at the foot of the raids panel ("[t] the tale of the last one"), on the day after the return. The line "Our raiding party is home from Silverstair: 5 of 5 dwarves" does not name it.

## Cause

`announce.sortie.home.*` in `src/ui/strings.ts` names no key, and a click on it goes to the party.

## What to do

1. Each of those lines ends with "[t] The tale." While the line stands on the screen, `[t]` opens the tale; so does a click on the line, in the log too. If `[t]` is taken on the main screen, use the free key nearest to it and write that one.
2. When somebody died on the raid, the pause that comes with the line offers the tale and going on.
3. The tale is told as it was: Silverstair's said "Twelve restless dead were in there, and not asleep" to a party sent to sneak "while they sleep". Where a sneak meets them awake, one sentence says what woke them.

## Done when

A player who only reads the lines of the main screen reaches the tale of his first raid in one key.

## Decision

The key is `[v]`: `[t]` is Threats on the main screen. It works while the line is among the last three or not a day old, and the log opens the tale for as long as it is kept. With a death the game pauses under either auto-pause setting, and the line ends "[v] The tale. [Space] goes on.". The tale of a sneak that found them awake has a line that says why: the dead sleep by day only, and some others never do.
