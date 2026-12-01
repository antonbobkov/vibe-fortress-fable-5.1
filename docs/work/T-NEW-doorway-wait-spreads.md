# T-NEW — Soldiers waiting at a doorway spread beside it

**Source:** T-845 ([report](../../reports/audits/2026-12-01-t845-breach-arena.md), § Why) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-845 stopped soldiers stepping onto a doorway with raiders beyond it (16 § Squads, At a doorway). In T-842's army arena the rule acts, but the squad behind the broken gate still loses all twelve in every siege. Every waiting soldier stands on the one tile from which its walk would step onto the doorway: the tiles to either side touch the doorway only diagonally, past a wall corner. In the trace, eight stand there at once, attacking at half pace for the crowd (22 § Crowding). The raiders on the doorway tile kill them one at a time, and 42 of the 48 soldiers' deaths in the traced sieges are on that tile. The tiles beside the doorway on the squad's side stay empty.

## What to do

- A soldier waiting at a doorway takes a place beside it on its own side, the way a loitering party spreads at a gate (18 § Party AI, Loiter):
  - the places are the tiles a walker reaches from the soldier without passing the doorway, within a few tiles of it, nearest the doorway first and then by tile index;
  - `CROWD_FREE` soldiers to a place;
  - a soldier on a place that is already full moves on to the next with room.
- The wait is kept by the doorway it began at, not by the soldier's next step, since a soldier walking to its place no longer steps toward the doorway.
- A hostile on the doorway or on the squad's side within those tiles is taken as a target: what came through is fought, not waited out.
- Re-run T-842's arena as T-845 did, both sides on GitHub, with the trace. Then the paired sweep, the defence check and the instrument.
