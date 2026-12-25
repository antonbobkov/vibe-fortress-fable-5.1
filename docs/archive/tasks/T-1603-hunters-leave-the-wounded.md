# T-1603 — Hunters go home and leave a wounded comrade in the snow

**Closed:** 2026-12-24.

**Source:** [T-1597](T-1597-one-archer-takes-every-arrow.md), its replay of a play-test 39 save · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

In the replay of `A12-wolves` (`out/t-playtest-39-saves/`, the arrows shared), four archers killed two wolves together. Ragnvald had one bite and lay down to wait for the medic's bandage. His three comrades, the order done, went home to sleep. A third wolf killed the medic on her way to him, and he bled to death 700 ticks later.

Each rule was right by itself: a bleeding dwarf far from the hall lies still, a medic goes to him alone, and a squad whose order is done is free.

## What to do

- A squad that was sent out does not leave one of its own lying outside: one comrade, fit for it, carries him home when the rescue rules allow it, and otherwise the squad stands by him until he is fetched or on his feet, for a watch at most. If 17 has a rule for a rescue by whoever is near, let the squad's members come first for it.
- A medic is not sent alone past a danger that the hall knows of when soldiers are at hand: she goes when they stand by the wounded, or he is brought to her.
- The Military panel says it: "standing by Ragnvald".

## Done when

The save, run again, ends without a medic killed on the way to a wounded hunter whose comrades were fit, and a test holds a squad beside its wounded.

## Decision

The squad stands by him, and he goes to meet the medic.

- While one of a squad that is out lies hurt in the open, his fit comrades stay within two tiles of him, order done or not. A kill order waits while its creature is out of his sight. It ends when he is bandaged and awake, under a roof or in somebody's arms, after one watch, on a new order, and at once for a raid or a `hearth` alert.
- Out cold, he is carried to his bed by the first comrade beside him. Only that one sets out for him, and the rest are free.
- Standing by was not enough: a serious cut kills in some 700 to 900 ticks, and the medic needs about 700 to the hunting ground. So a soldier whose squad stands by him does not lie and wait. He sets out for his bed, and lies still once the medic is within ten tiles with the bandage in hand.
- That last part holds for every bleeding patient on its way to its bed. Before, a patient walked past its medic and died at the hall door with her behind it.
- No gate on the medic: she goes as before. Either the squad stands where she goes, or he comes to her.
- The panel says "3 standing by Ragnvald T.", "1 carrying Ragnvald T. home" and "1 wounded, outdoors" (it said "in hospital" of one lying in the snow).

## Figures

The order to kill all four wolves of `A12-wolves`, 3,500 ticks, from 20 starts (the save played on 0 to 450 ticks first), on the final code with the hunting party's changed wait (T-1599). Dead dwarves in all, and in brackets those not of the squad.

| Save, starts | Without the rule | With it |
|---|---|---|
| `A12-wolves`, 20 | 55 (3) | 36 (1) |
| `A14-revenge`, 10 | 22 (0) | 17 (0) |

- The save itself, unshifted, now ends with nobody dead, with the rule and without: the changed wait already does that.
- The one outside the squad was a hauler on her way back from the hunting ground, not on her way to a wounded hunter.
- The parts, measured on `A12-wolves` before that change of the wait: without 47, stand by and carry only 43, and go to meet the medic 32, and lie still when she is near 29.
- In that run 17 of the 29 died within 350 ticks of the wound, several serious cuts at once. No medic can be in time for those.
- When a wolf is in his sight his comrades fight it while he walks on, so he can be a dozen tiles ahead of them.
- `pp_defence` (m8) passes.
