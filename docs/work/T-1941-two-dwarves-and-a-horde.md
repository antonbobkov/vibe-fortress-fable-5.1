# T-1941 — A hall of two draws the raid of a rich one

**Source:** [play-test 75](../../reports/audits/2027-01-01-playtest-75.md), saves `45-sp24-two-left`, `54-au26-horde-told`, `59-year4` · **Kind:** balance · **Severity:** medium · **Size:** M · **Needs:** the owner's word, and a measurement · **Status:** open

| When | Dwarves | Wealth | Renown (of it for goods) | Came |
|---|---|---|---|---|
| Autumn 14, Year 1 | 15 | | | raid of 14 |
| Spring 4, Year 2 | 15 | 7,900 | 8 | raid of 15 |
| Autumn 16, Year 2 | 17 | 15,800 in spring | 16 in spring | horde of 27 |
| Autumn 22, Year 2 | 16 | | | siege of 48 |
| Spring 20, Year 3 | 13 | 19,700 | 36 (19) | horde of 32 |
| Autumn 27, Year 3 | 18, eight of them two months here, four of them children | 28,200 | 33 (27) | horde of 33 |
| Spring 1, Year 4 | 2, and 12 new | | 42 (38) | to come |

After a lost battle nearly all that draws the next one is what the dead left: their own steel, and the goblins'. Threats says so plainly ("Renown 42: goods 38"). So a hall that has just been broken gets the same horde again two seasons later, and the way out, to sell the steel, is not told.

The comeback itself is lovely and must stay: two dwarves left, eight newcomers, then eight more, a harvest fire.

**To choose from:**

1. Leave it. Peril 4 is peril 4, and the drawbridge held every raid and siege that came without sappers.
2. Say it: when renown has risen by loot, a line that names the way out: "The raiders' steel draws more raiders. Sell it at the depot, or melt it."
3. Loot counts for renown only in part (half, say) until a dwarf bears it.
4. After a raid that killed more than half of the hall, the next raid is sized for the dwarves who are left, for two seasons.

I would take 2 now, and measure 4.

**The ten days of rest after a siege** (18 § After a siege) worked as written and were announced, but hardly felt like rest: bandits came one day later, a warg the same day, an ambush on the tenth. The raid had been six days before the siege. If rest is the aim, let it hold for bandits and ambushes too, or let the raid and the siege of one season stand further apart.

## Done when

The owner has picked; then a paired sweep at peril 4, with the halls that fell looked at one by one.

## Measured

**How often does a hall that lost more than half its people get a raid or a siege of the same size within two seasons (56 days)?** In the long halls every time it could, 3 of 3, but it seldom happens. The numbers are small.

| Where | Halls broken so | The same size again within 56 days |
|---|---|---|
| Long halls, 37 runs of the two latest sweeps (12 halls, 316 years; 25 of the runs at peril 2 to 4) | 4 times in 3 runs, all at peril 3 and 4 | 3 of 3: on day 56, 14 and 3. In the fourth nobody was left |
| Play-test saves 37 to 75 (20 halls, 65 years) | 10 times in 3 halls, several of them branches of one fight | 0 of 1: the only one played on for two seasons (play-test 75) had its horde on day 63 |

The third of the long halls was broken by an ambush, whose size the runs do not keep; the raid after it was of 12. For comparison, any raid or siege of the long halls, whatever it did, is followed by one as large (nine tenths or more) within 56 days in 28% of cases at peril 2, 33% at peril 3 and 39% at peril 4.

## Progress

- **Choice 2 is built** (branch `t-soil-and-loot`): `hint_loot`, once in a hall, where raids, sieges or ambushes come, when the spare arms and armor nobody there made come to 5 renown and a fifth of the whole. It would have come in play-test 75 in the days after the horde of Spring, Year 3. The words differ from the ones above, because a sale does **not** lower renown: what is given and what is received both count as trade for a year, which is always more than the arms came to. Melting does, and a gift does. Renown is worked out once a day, and each day moves it 2/29 of the way, so half the fall is there after ten days.
- **Open, for the owner:** choices 1, 3 and 4, and the ten days' rest.
