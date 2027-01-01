# T-1916 — A beast at the gate, and sixteen soldiers look on

**Closed:** 2026-12-31.

**Source:** [play-test 72](../../../reports/audits/2026-12-31-playtest-72.md), finding 1 · **Kind:** rule and words · **Severity:** high · **Size:** S to M · **Status:** done

## What was seen

Six dwarves of Stormcrown died to animals at the pond and the pasture in Years 5 and 6, more than to everything that came out of the caverns in the same time on Calm days: Thurid Flintaxe and the child Magnar Shalegate (one crocodile, Autumn 10 and 11, Year 5), the Thane Borin Coaldelve and Sverre Grimshield (boars, Spring 2, Year 6), Dagr Saltmantle and Marr Stonefoot (one crocodile, Winter 28 and Spring 1, Year 6). Each time sixteen to twenty-nine soldiers stood at posts, some of them within twenty steps.

The game says it in time: "A crocodile is close to Dagr Saltmantle, who is outdoors. [m] [S-k] sets a squad on it, [m] [3] calls everyone in." Dagr was dead five hours later. But:

- The line is an alert. It does not stop the clock, as the danger line of a cavern monster does. At full speed five hours are two seconds.
- It comes often. In play-test 71 it came eight times and nothing happened, and when it mattered nobody read it any more.
- Squads on hold at a post do not go, and squads on pursue go only for what they see. A crocodile in the water is not seen, so no order can be given against it either.
- After the first death the next fetcher goes out for the work that the first left lying.

## To choose from

1. **The clock stops once for each beast**, when it is close to one of ours outdoors for the first time, and again after it has drawn blood. Words as now. Nothing else changes.
2. **The nearest squad on duty goes by itself** when a beast attacks one of ours within some 30 steps of its post, kills it or drives it off, and comes back to the post. A squad on hold stays: then the line says who stands near and holds.
3. Both: 2 is the help, and 1 only when no squad is near enough.

**My pick: 3.** A beast by the pond then stays a danger for a hall without soldiers and for who walks far, and is none at the door of thirty in steel.

Whichever it is: nobody takes a job beside water that holds a beast which has killed there within the day.

## Check

`out/t-playtest-72-saves/stormcrown-y6-winter27.deepholm`, left alone for two days: a crocodile takes Dagr at the pasture on Winter 28. With 3, Halla Saltmantle and the others at the gate (41,59,z31) come within the hour. A unit test for each rule; the sweep, for the dead of the first years.

## Decided and built

Way 3. The rules are in 16 § Squads (A beast at one of ours), 08 § A dwarf in danger and 11 § Where one of us fell; the code in `combat/beast-aid.ts`, `animals/forage.ts` and `jobs/death-place.ts`.

- The nearest squad on duty, not on hold, whose post is within 30 tiles and 45 steps of walk of the one attacked goes by itself and comes back. It does not go in a raid, siege or alert, through a locked door, or where nobody can come at the beast: then it goes home after an hour and is not called to that beast again for half a day.
- Only those go who hold a weapon and wear metal on the body, and against a pack metal on head and legs too; a squad with fewer than two such does not go. The others keep the post, and the clock stops.
- The clock stops once for a beast close to one of ours outdoors when no squad will go, and once more after it has drawn blood. The line says which squad will go, or which stands near on hold.
- Nobody takes work within two tiles of deep water for a day after a beast of that water has killed there, while it is about.

## Measured

- **Stops.** All 64 play-test saves, four days each: the beast line stopped the clock 6 times where it stopped it never before; all lines that stop it, 146 before and 152 now.
- **Who may go: the first version did harm.** It sent whoever held a weapon. In the sweep (run 53078293995) three soldiers bled out to a bear, and none on the base: lone watchmen, two of them with a pick, sent together from two posts. The arena (`t1916_beast_arena`, 300 fights a row, paired; runs 53091225013, 53092794912, 53096265957, 53097381865) then gave, for squads on active duty 25 steps off, soldiers dead for going:
  - three wolves: two to six with no armor, in leather or in mail alone, 0.29 to 0.44 more (each ± 0.08 or 0.09); two to four in helm, mail and greaves, with or without a shield, nobody dead either way;
  - a bear: three lone spearmen 0.12 ± 0.06 more; two or more together no difference shown, in any armor;
  - a crocodile: four with no armor or in leather 0.09 ± 0.05 more, four in mail -0.02 ± 0.06.
- **What it is good for** (final version, run 53098834797, the same seeds). Squad at its drill, soldiers dead: five in iron, bear 0.25 to 0.03 (-0.22 ± 0.05), crocodile 0.54 to 0.21 (-0.33 ± 0.07); three in mail, bear 0.73 to 0.36 (-0.38 ± 0.07). Of the others, with three wolves about, 0.05 or 0.06 fewer die (± 0.03). **The one attacked first dies nearly always, before and now: the squad comes too late for him.**
- **Saves with a beast set on somebody** (41 of 64 had one outdoors near a post; squads put on pursue; one day; one game each way). Killed by a beast: bear 9 before, 4 now; crocodile 7 before, 8 now. Fewer in five saves, more in one, which chance alone gives about one time in five (p 0.22). It is no proof that fewer die.
- **Sweep** (twelve halls, nine years, base 938af788b; the six where a squad had gone played again with the final version, run 53098837110). Deaths a hall 16.3 before, 16.7 now (+0.33, 95 in 100: 0.00 to 1.00), the whole of it from one hall, p3-2, 19 and 23, where a squad went once and the game then took another way; by beasts 8 and 8; the first three years the same in every hall. The other eleven play out the same. So the sweep shows no harm, and no good either: in 108 years of halls a squad went once, since the script's watches are small and poorly armored.
- **The case of the play-test** (`stormcrown-y6-winter27`, as saved): Dagr and Marr die as before. All three squads at the gate are on hold, and stay; the clock stops and the line names them. With the squads on pursue the Stone Axes go and come back.
