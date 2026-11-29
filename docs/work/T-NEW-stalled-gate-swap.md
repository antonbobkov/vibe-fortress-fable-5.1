# T-NEW — The three-year script's gate swap stalls on an unclaimed deconstruct job

**Source:** T-823 (the picklock), its branch probes · **Size:** S · **Needs:** — · **Status:** open

## Why

T-822's script swaps the gate's stone doors for metal ones (`keepMetalGate` in `test/scenarios/three_years_fortress.ts`): while the alert is Calm and no threat is on the map, it takes one gate door down (`DeconstructBuilding`) and puts it up again of metal. On the T-823 probe of `three-years-p4-6` at shift 100 the north door was marked on day 77, and its `deconstruct:<id>` job stayed `open` (not blocked, never claimed) for the rest of the run, so the door stood of slate and a picklock picked it on day 144. The south door's job, ordered on day 62, was done within two days. Master's own sweep shows the same family of faults: `three-years-p4-4` at shift 50 fails the `gate doors built` witness on master `a703e13a` (run 46248296212).

Two more faults of the same swap, found and fixed on T-823's branch and then left out of it (they moved timelines that met no picklock): the second gate door of a swap is cancelled and put up of stone, because the planned metal door claims the one metal door in stock and the check reads "no metal door to hand" (`gateDoorMaterial` counts available doors only); and the order is for iron only, though a fortress may have steel, bronze or copper bars and no iron (`three-years-p2-5`, shift 100: five steel bars, no iron). Keeping the planned metal door leaves the gate open on that side for the days it takes to hang, which cost dwarves on T-823's sweep (b3512877, run 46286870626) at peril 4's raids; a fix should keep the old door until its replacement is ready to hang, or swap only well clear of the next raid.

## What to do

- Find why the north gate door's deconstruct job is never claimed (its work tile, the labor its slate needs, the watch post or a war dog on the tile outside it), journalling the gate doors and their `deconstruct:<id>` jobs once a day, as T-823's commit b3512877 did (`three_years_gate`: `down: ["-", "open:null"]`).
- Answer these in the script as a player would (or in 14, if the job cannot be taken from where it stands), and check `three-years-p4-6` shift 100 and `three-years-p4-4` shift 50.
