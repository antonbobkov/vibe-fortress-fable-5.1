# T-1840 — A raid that never leaves

**Closed:** 2026-12-28.

**Source:** [play-test 61](../../../reports/audits/2026-12-27-playtest-61.md), finding 1 · **Kind:** bug · **Severity:** high · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Thirteen were ordered to the iron boar's lair, two days away, on Summer 15 of Year 5. The page gave 12 won of 17. Six days later they had not left, and I called it off. How many stood there when I looked: 4, 6, 10, 9, 5 and 6 of 13. Those who had come went home again: "gone for a drink", "at a meal", "asleep". One marched with an infected wound.

A replay from the same save with one squad and a medic, seven in all, did no better: 2 of 7 after two days, 3 of 7 after three.

T-1680 mended the same thing for a hall of about twenty and is closed. Its second point, "whoever has come to the edge stays there while the rest come", does not hold here.

## Cause

`gather()` in `src/systems/sorties/road.ts`: the party moves on only when all of it stands within two tiles of its place at one look, first at the depot and then again at the edge of the map. `MUSTER_NEEDS` and `WANT` let a dwarf who has come go away again for a drink, a meal or a bed. The larger the party and the longer the way to the edge, the less likely that one moment is. I did not compare with an older build.

## Ideas

1. Who has come once has come. The party leaves when each of them has reported and stands within some twenty tiles, or is on the way back from a meal.
2. The party eats and drinks from what it carries. The page already sets aside 17 food and 26 drink for it. One who waits sits down there and sleeps there.
3. The wounded are not called. The page says so before the order is given.
4. The question says how many have reported in all, and not only how many stand there now.

**My pick:** 1, 2 and 3.

## Done when

- From the save below, both squads leave within three days without a question, at each of six starting hours.
- The same for one squad.
- A test holds a party of thirteen.

## How to reproduce

`s25-su15-y5-before-the-boar` in the main checkout's `out/t-playtest-61-saves/`: [r], the iron boar's lair, tick both squads, [Enter], and let the days run. `s26-su18-y5-muster` is the third day.

## Decision

Built as picked, 1 to 4, with what the replays showed besides. The rules are in 27 § The muster.

- **What truly broke it** was a badger. One in sight ended the march of all who saw it. Those on duty without a target then went home for a seat or a talk, half a day's walk each way, and those off duty ran all the way to the hall. Now a foe on the way is fought or kept clear of, and everybody goes on.
- **Who has come once has come**, at the depot and again at the edge. At the edge he must be within 20 tiles as they step off.
- **Who waits** eats, drinks and sleeps there. The food comes out of the hall's stock, as that for the road does, and is not taken from the road's own count.
- **One in six** may be missing without a question: 1 of 6 to 11, 2 of 12 to 17. The others go when the time is up, or at once when he cannot come, and the log names him. This is less strict than T-1680, which let nobody be left without the player's yes. Of five or fewer nobody is left so, and more than one in six is still asked about.
- **The wounded** were already not called, and the send screen says "stays: hurt": every infected or bleeding wound makes a patient. The one with the infected wound was bitten on the way. Such a one now stays at home by the rule of one in six.
- **Squads called to a comrade** (T-1833): one of a raid comes only where those there are too few for the foe. A foe inside the doors calls those who have not set out for the edge yet. The medic asleep at the edge is no longer fetched home to bandage somebody.

## Proof

From `s25-su15-y5-before-the-boar`, ordered 0, 4, 8, 12, 16 and 20 hours later. Before: called off after 3.2 days (0 hours, both squads and a medic). After, nobody was asked anything:

| Sent | Days until they left | Left at home |
|---|---|---|
| both squads and a medic, 13 (with the batch merged) | 2.4, 1.6, 1.9, 1.7, 1.3, 1.5 | one hurt by a badger, once |
| The Hearthguard and a medic, 7 | 2.2, 1.6, 1.6, 1.4, 1.2, 1.5 | nobody |
| The Cold Bolts and a medic, 7 | 1.4, 1.5, 1.9, 1.7, 1.4, 1.5 | one hurt by a badger, twice |

Five were followed home. Thirteen beat the iron boar twice, and all came home, ten of them with broken bones, with 641 marks of goods. Seven and six turned back from it with two and three dead, and thirteen from the old root with four dead. Loot, tale, grudge book, hospital and the walk home worked each time.
