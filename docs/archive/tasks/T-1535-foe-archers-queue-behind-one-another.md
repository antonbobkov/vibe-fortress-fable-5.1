# T-1535 — Gloam archers stand for hours behind one another, holding their fire

**Closed:** 2026-12-23, in e5ce2c39a.

**Source:** play-test 34, 2026-12-23 · **Size:** S · **Needs:** a balance pick · **Status:** done · **Severity:** minor

## What was seen

Whitefield, the ambush of Autumn 4, ticks 71359 to 71567: two Gloam archers stood on (32,32) for 208 ticks, more than four hours, aiming at Thrain at (45,45). A third archer stood on (33,33), in line, and held its own shot for the warriors before it. None of the three stepped aside. Thrain shot at them all the while.

It is rare: on other days the longest hold was 10 to 36 ticks, for either side. It is by the rule: only a soldier on duty steps aside to a clear line (16 § Ranged resolution, Held shot; `clearLineStep`), so a hostile never does. A pack that comes on in one straight line, as T-1503 makes it, is what lines them up.

Look now says "Aiming at Thrain Deephold: waits, a gloam archer is in the way", so it no longer looks like a fault.

## What to do

Proposal, not done: let a hostile shooter step aside as a soldier does. It makes raids harder, and the hardest peril is already hard, so weigh it with a paired sweep: deaths at perils 3 and 4, and hits by archers a raid. Leaving it is a fair choice too: the dwarves gain by it.

## Decision

Not built: a hostile shooter stays in line and holds its shot, as 16 § Ranged resolution (Held shot) says, and only a soldier on duty steps aside. The dwarves gain by it, it is rare, and the hardest peril is hard enough. Look already says why an archer waits. No change to code or spec.
