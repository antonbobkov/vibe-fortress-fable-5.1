# T-1883 — Wounded in the deep, and the only bed is 23 levels up

**Source:** [play-test 66](../../reports/audits/2026-12-30-playtest-66.md), finding 4 · **Kind:** words · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

Summer 27 of Year 4: three hollow crawlers at the deepsilver vein, eighteen soldiers waiting for them. We won in four hours. Leif Shaleroot lay in the vein and bled to death in the next four, and no bandage came: the hospital was 23 levels up. The game said that he was wounded and needed care. It did not say that nobody could be there in time, nor what would have helped.

I then built a second hospital by the magma, and on Autumn 11 it had Ranulf Granitevein in a bed within the hour. So the cure is there and is a good one. A player has to think of it alone, after a death.

**Proposed:** once a dwarf is wounded and the way to the nearest hospital bed is longer than it takes him to bleed out at the pace of someone who carries him, say so with the wound, once a season: "The nearest hospital bed is 140 steps away. A hospital down there would be nearer: [z]."

**Check:** `out/t-playtest-66-saves/s37-su27-the-deep-stirs`. A unit test of the line with a near and a far bed.
