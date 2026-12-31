# T-NEW — Thieves take what lies outside, and the game does not say so

**Source:** [raids weighed](../../reports/audits/2026-12-31-raids-weighed.md), section 2, asked by T-1914 · **Kind:** words · **Severity:** low · **Size:** S · **Needs:** the owner's word · **Status:** open

A thief goes for the dearest thing under the open sky and comes inside only when nothing lies out there (18 § Party AI). All six thefts of play-test 71 were from the depot or a battlefield. The Threats page says "It wants the dearest thing it can carry", and the tip after the first theft speaks of dwarves, dogs and a locked door. So the player guards the door, which works, and loses what lies before it.

**My pick**, no rule changed:

- `hint_thief`: "Thieves take what lies outside first: on the depot, or where somebody fell. Bring it in, or keep a war dog by it. A dwarf sees a thief only 6 tiles off."
- `ui.threats.who.thief`: "A snatcher is a thief. It wants the dearest thing that lies outside, or a small animal, and comes in only if nothing does. No children."

**Check:** the hint's and the Threats page's tests; `ui-keymap-and-screens.md` has the hint's words.
