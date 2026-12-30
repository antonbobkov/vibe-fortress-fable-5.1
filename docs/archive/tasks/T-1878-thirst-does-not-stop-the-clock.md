# T-1878 — Twenty-five dwarves dying of thirst do not stop the clock

**Closed:** 2026-12-30.

**Source:** [play-test 65](../../../reports/audits/2026-12-29-playtest-65.md), finding 3 · **Kind:** words and a pause · **Severity:** medium · **Size:** S · **Status:** done

The midwinter feast of Year 2 drank 125 of the hall's 212 drinks. Nothing was brewed after it, and that was my doing: I let the clock run. The game told me on Winter 17 ("Drink is running low: 41 left, about 5 days for 25 dwarves. No brew is ordered at Still #1: [o] orders one.") and on Winter 23, when it was gone and the water outside was ice. On Winter 25 ten dwarves were "dying of thirst", on Winter 28 all twenty-five. The first day of spring melted the ice, and nobody died.

Two things could be better:

1. **The line is amber and does not stop the game.** An ambush that five traps deal with stops it. "10 dwarves are dying of thirst" passes by in the log at full speed. It could stop the game once, the first time in a dry spell that several are dying of hunger or thirst.
2. **The feast's panel counts drinks, not days.** "It uses them up, and would leave 87 drinks" sounds like plenty. For 25 dwarves it is about ten days, in the middle of a winter that has 14 left. "87 drinks, about 10 days" would say it, in the words the low-drink line has already.

**Check:** `out/t-playtest-65-saves/s30-wi11-y2.deepholm`, with the feast called and no brew ordered: the first line comes on Winter 17.

## Progress

**Both are built.**

1. The first time in a spell that several are dying of thirst, or of hunger, the day's line turns red and stops the game, and says what can be done. Several is one in five of the hall, three at least and ten at most. It follows "Auto-pause on danger" (and "Auto-pause on alert", as the line did before). It does not stop again for that need until nobody has been dying of it for three days; a save keeps this.
2. The feast's panel says "It uses them up, and would leave 0 good meals and 87 drinks, about 10 days for 25 dwarves."

Played on `s30` in the browser: the feast left 87 drinks, and on Winter 25 the game stopped with "5 dwarves are dying of thirst: Brand, Marr, Njal, Ulrik, Torgeir. No brew is ordered at Still #1: [o] orders one. The water outside is frozen, and cut ice makes no drink." It did not stop again by Spring 5, though more of them were dying each day.

Not measured: whether one in five is the right share for halls over 50.
