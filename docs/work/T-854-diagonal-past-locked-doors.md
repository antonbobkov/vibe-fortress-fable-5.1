# T-854 — A walker steps diagonally between two locked doors

**Source:** T-835 (the six-year trace of `playtest-1126-p2` at peril 3, § Trace in [T-835](../archive/tasks/T-835-siege-wipes-the-script.md)) · **Size:** S (a rule call, then a pathing rule and its test) · **Needs:** — · **Status:** open

## Why

22 § Movement allows a diagonal step "only if both orthogonally adjacent tiles are not `wall`, `tree`, `boulder` or `fortification`". A door is none of these, locked or not. So where two doors stand at right angles, as the three-year script's second line does (a door on each of the four ways out of the stair's foot), a walker on the foot steps diagonally to the dug tile between them, past both locked doors.

In the six-year trace a siege of 32 came down the shaft to the stair's foot in Year 5 and killed 64 dwarves in the halls behind four locked doors of the second line: the foot's south-east corner was floor. At peril 2 the same seed's siege of Year 5 came in by the north-east corner. T-835 teaches the script to wall the four corners, as a player who sees it would. A player who does not see it has an airlock that leaks, and nothing in the game says so.

## What to do

- Decide whether a door counts as solid for a diagonal step beside it: every door, a closed or locked one, or none (the present rule).
- If it changes, it is 22's movement rule and its path labels (a locked door already splits the labels it blocks); check the defence fortress and the airlock patterns of 19, and run the sweep paired with its base.
