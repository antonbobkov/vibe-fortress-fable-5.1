# Pending Decisions

Choices awaiting confirmation and unresolved contradictions, per
[the ambiguity protocol](process/ambiguity-protocol.md). Accepted rules belong
in the specification; a resolved row is deleted after its rule is folded there.

| Id | Date | Task | Choice | Awaited |
|---|---|---|---|---|
| D-257 | 2026-12-07 | T-928 | Graphics is the default display: a player with no stored display starts in graphics mode, a stored one (either mode) is kept, and a failed graphics start falls back to glyphs. Glyphs stayed the default until the graphics parity audit and four graphics play-tests, which all recommended graphics. Folded into 23 § Graphical mode › The mode and `ui-keymap-and-screens.md` § Settings. | Decided by the owner, 2026-12-10 |
| D-258 | 2026-12-28 | T-1856 visitors removed | Visitors are out of the game: the guests at the door (system 28: a maker, kin, a captain's mother, the Thane next door; T-1787, T-1799, T-1800 and the guests' parts of T-1822 and T-1826) and the traveller snowed in (21; T-1693) were removed at the owner's request, "I don't like this direction." What was built is recorded in [guests as built](../reports/designs/2026-12-28-guests-as-built.html), and the last commit with the features is `761b9b182`. An old save with a visitor loads, and the visitor leaves (21 § State, *Saves with a visitor*). If a later play-test again finds a winter empty, visitors are not the answer to reach for without asking the owner. | Decided by the owner, 2026-12-28 |
