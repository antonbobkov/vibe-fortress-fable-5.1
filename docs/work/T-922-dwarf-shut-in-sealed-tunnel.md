# T-922 — A dwarf starves shut in a sealed tunnel's stair

**Source:** [T-908's work file](../archive/tasks/T-908-sapper-up-into-cave-farm.md), its six-year probe of `three-years-p4-1` at peril 4, breakers on (run 47752960508, branch `t908-cave-farm` at `1a81039e`) · **Size:** S · **Needs:** — · **Status:** open

## Why

On that probe day 231's sapper cut a stair down from the gate's ground at (3, −4, 0) and dug one tile into the lining's tile (3, −3, −1) beside the cave farm, whose wall was planned and not yet built. `keepTunnelsWalled` walled the tunnel on day 234 at (3, −2, −1), and `keepShaftsFilled` channelled the stair's top on day 234 and laid a floor over it on day 237. A dwarf died of starvation on day 254 at the stair's foot, (3, −4, −1), under a Hearth alert (the ambush trace marks it a soldier): shut in between the floored top and the walls, as far as the trace shows. The base (run 47752934643) had no such death; its tunnels went elsewhere. On the next commit (`e18a9472`, run 47816973907), whose underside waits for the lining's walls, day 231's tunnel went elsewhere too and nobody starved, so this was not seen again, but nothing in the sealing rules prevents it. Master `15636ac4`'s own probe (run 47852971325) starved two dwarves in tunnels' stairs a level under the gate's ground, at (2, −4, −2) on day 298 and (1, −5, −2) on day 341, both under a calm alert, after the tunnels of days 231 and 277 were walled.

## What to do

- Trace the dwarf: when it went into the stair, what it was doing (a builder or miner on the sealing jobs, a hauler, a sheltering civilian), and which wall or floor closed it in.
- Have the script answer as a player would: seal a tunnel only with no fortress creature inside the part being shut off, or leave a way out until the last tile is placed.
- Measure with the six-year probe `three-years-p4-1:4:1` and a paired sweep.
