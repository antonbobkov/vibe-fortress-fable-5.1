# T-1831 "Research" and "Designate"

**Closed:** 2026-12-27.

**Source:** the owner, 2026-12-27: "To work out" -> "Research"; "Dig" -> "Designate".

"To work out" is the heading of the studies in the Workshop panel, Build and Add order. "Dig" is the name of the `[d]` menu, which also marks trees, plants and stone to smooth; the one action in it that digs keeps its name.

## Done when

The screens, hints, help and tutorial say so alike.

## Decision

- A study is called "research" wherever a screen, hint or tutorial step names it: the headings, `[t] research`, "being researched", "not researched yet", "Research: Craftsdwarf's workshop" in Orders. The ids, and the word "study" in the code and the specification, stay.
- The log line at its end ("Urist has worked out the forge…"), the thought, the milestone, the person's tale and the carvings keep "worked out": they are told, not labels.
- The bottom bar reads `[d] designate`. The action Dig in the menu, the job Dig, and sentences about digging stay.
- The longer word would have pushed Labors off the bar at 80 columns. The bar's entries now stand one cell apart where that shows an entry more (Labors at 1280 wide; Look at 1920 in glyphs), and two apart otherwise.
