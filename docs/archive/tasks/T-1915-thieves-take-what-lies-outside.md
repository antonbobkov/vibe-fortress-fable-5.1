# T-1915 — Thieves take what lies outside, and the game does not say so

**Closed:** 2026-12-31.

**Source:** [raids weighed](../../../reports/audits/2026-12-31-raids-weighed.md), section 2, asked by T-1914 · **Kind:** words · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** done

A thief goes for the dearest thing under the open sky and comes inside only when nothing lies out there (18 § Party AI). All six thefts of play-test 71 were from the depot or a battlefield. The Threats page says "It wants the dearest thing it can carry", and the tip after the first theft speaks of dwarves, dogs and a locked door. So the player guards the door, which works, and loses what lies before it.

**Done** (decided by the orchestrator, words only, no rule changed):

- `hint_thief`: "Thieves take what lies outside first: at the depot, or where somebody fell. Bring it in, or keep a war dog beside it. A dwarf sees a thief only 6 tiles off, a war dog 10."
- `ui.threats.who.thief`: "A snatcher is a thief. It takes the dearest thing that lies outside, or a small animal, but no children. It comes in only if it finds nothing there."

**Check:** the hint's and the Threats page's tests; `ui-keymap-and-screens.md` has the hint's words.
