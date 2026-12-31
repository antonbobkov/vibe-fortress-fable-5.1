# T-1890 — "Any material" takes the deepsilver

**Closed:** 2026-12-30.

**Source:** [play-test 67](../../../reports/audits/2026-12-30-playtest-67.md), finding 6 · **Kind:** a choice · **Severity:** low · **Size:** S · **Status:** done

Spring 1 of Year 5: three breastplates ordered of "any material". The smith took three bars of deepsilver, won at the price of eight dwarves, and made one poor breastplate worth 2,500 ☼.

**To choose from:**

1. Leave it. It is a good story: the poor breastplate went to the hall's best spear.
2. "Any material" leaves out deepsilver, and the order says so: "any material but deepsilver". Whoever wants it names it.

I would take 2: a thing that costs lives should not be spent by a default.

## Picked

Way 2, by the orchestrator (2026-12-30).

## Progress

Done on `t-fight-words` (2026-12-30). The rule is in 12 § Scarce materials, *Only by name*.

- An order, a build, a study's trial, a whim's gift and what an idea takes beside its own stuff leave bars and blocks of deepsilver, also when nothing else is there: then the order waits and says why.
- Said where the player reads it: "any material but deepsilver" on the order and in Add order, "deepsilver (2) · only by name" in the list, "any but deepsilver" in the build menu.
- An order that names deepsilver takes it, also one from an old save. An order of any material from an old save leaves it from now on. An idea whose own design is of deepsilver still takes it. Finished things (a squad's arms, a door) are used as before.

**The long halls.** No sweep is needed: the scripted halls never spend deepsilver by "any material". Of the twelve only p0-1, p0-2, p1-1 and p3-1 ever hold a bar of it. Those four were played nine years with the rule and without, side by side (run 52891907429, against `8ac7a30d7`): each pair ends on the same world hash. The other eight hold none, and without it every filter stays as it was.
