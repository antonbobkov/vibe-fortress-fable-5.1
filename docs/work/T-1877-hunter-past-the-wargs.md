# T-1877 — A hunter goes past two wargs for an elk nobody asked for

**Source:** [play-test 65](../../reports/audits/2026-12-29-playtest-65.md), finding 1 · **Kind:** missing words, and a rule to weigh · **Severity:** medium · **Size:** S · **Needs:** the owner's pick of 2 · **Status:** open: 1 is built, 2 waits for the owner

Two wargs had stood in the valley for 19 days and had been told of once, when they came. On Autumn 13 of Year 1 Astrid, our first miner, took a looted bow from the store and went after an elk ten tiles from them. She was dead within the evening, and a second dwarf died in the fight for her body the next day. They are the only two deaths of the two years.

I had ordered no hunt. Elk are "hunt: yes" from the start, and every grown dwarf had Hunting on, so the first bow in the store makes a hunter of whoever is free. The game said nothing before the first blow. The alert "A wolverine is close to Baldr Grimvein, who is outdoors" (08 § Habits, *A dwarf in danger*) is for the foragers that hunt dwarves, wolverine, ice bear and hyena. It worked four times in this same hall. A warg is none of them.

**Ways:**

1. The same alert for a beast that attacks on sight (warg, wolf pack). Words only.
2. A hunter passes over game that stands near a known dangerous beast, as gatherers and woodcutters keep off a place already. This changes a rule of the simulation and wants a paired sweep.

**My pick: 1 now, 2 if it goes on.**

**Check:** `out/t-playtest-65-saves/s14-au13-astrid.deepholm` is the evening she died. `s13-au11-depot-burns` is two days before it.

## Progress

**Way 1 is built.** The alert "is close to …, who is outdoors" comes for every beast of the surface that attacks on sight, with a habit or without (warg, wolf, bear, wolverine, snow leopard and the others). How often is as it was: once in half a day a beast, three times a season with its arrival counted, a pack as one beast.

The old conditions alone would not have helped. On `s13` the wargs slept, or stood behind trees, until the moment they hunted, and the alert came 14 ticks before the first blow (0.7 seconds at normal speed, 3 of 3 fights). So the alert no longer asks that the beast is awake or sees the dwarf. It asks that he is within 16 tiles (it was 12) and two levels, and that the beast can walk to him. The same save then gave 345, 230, 287 and 170 ticks before the first blow (8 to 17 seconds, three to seven hours of the game).

Over the saves of play-tests 45 to 65, two days each, a hall got 0 to 3 more of these alerts than before, and most got none.

**Way 2 is open.** Whom hunters go after is unchanged: the owner decides whether a hunter passes over game near a known dangerous beast.
