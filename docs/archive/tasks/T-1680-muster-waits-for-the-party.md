# T-1680 — A raid leaves with whoever happens to stand there

**Closed:** 2026-12-25.

**Source:** [play-test 46](../../../reports/audits/2026-12-25-playtest-46.md), finding 1 · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Nine were ordered to the goblin camp Wind's Rib, and the screen had tried the fight for nine: 42 won, 6 turned back. The log then said "Our raid on Wind's Rib has left: 5 dwarves." Nothing said who had stayed at home, or why. The five were beaten and two were put in a cage.

Of 18 orders, 10 left complete, 5 left short (4 of 6, 5 of 9, 2 of 6, 2 of 3, 3 of 5) and 3 were "called off: too few came to the muster". It depends on the hour. The same nine, ordered 0, 6, 12, 18, 24 and 36 hours after one save, left as 5, 5, 7, 9, 9 and 9.

## Why

`gather()` in `src/systems/sorties/road.ts` waits until all are there or the time is up (`MUSTER_DAYS`, then `MARCH_DAYS` at the edge). Then it drops from the party whoever is not there at that moment and still called.

One failed muster, followed hour by hour: six of seven stood at the map's edge from the fourth hour. The seventh was four tiles short when he turned round to sleep. The six waited, then grew tired and hungry themselves, a badger came, and they went home one by one.

## How to reproduce

Saves in `out/t-playtest-46-saves/`: `h-sp5` (send both squads and the medic to Wind's Rib at once, and again after 24 hours); `f-au25` (Kettlehythe, called off).

## What to do

My pick, in this order:

1. Whoever is called eats, drinks and sleeps before he sets out for the muster, and then stays called until the party leaves.
2. Whoever has come to the edge stays there while the rest come.
3. When the time is up and somebody is missing, the party does not leave by itself. The game pauses on a question: "Halla Wolfstone, Jarl Saltfoot and 2 more have not come. Halla sleeps. Go with 5? [y] go, [w] wait a day, [n] call it off", with the odds tried again for those who are there.
4. The log names who stayed: "has left: 5 of 9 dwarves. At home: ...".

## Done when

- From `h-sp5`, all six starting hours bring nine to the edge, or the question is asked.
- No party leaves smaller than ordered without the player's yes, and a call-off says who was missing.
- Tests for both.
