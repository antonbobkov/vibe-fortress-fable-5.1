# T-1884 — The names hide the fight

**Source:** [play-test 66](../../reports/audits/2026-12-30-playtest-66.md), finding 5 · **Kind:** look · **Severity:** low · **Size:** S · **Needs:** mock-ups, then the owner's pick · **Status:** waits for the owner's pick

In graphics, name labels stand over foes. With two dozen goblins on a dozen tiles the labels stack five and six high, and in a tunnel they cover the very tiles where the blows fall. The battle in the rye (Summer 18 and 19 of Year 4), the best of the play, was hard to see for that reason.

**To draw and choose from:** labels only under the pointer once more than so many are near each other; one label for a crowd ("goblins x12") at its edge; smaller labels that fade while blows fall there.

**Check:** `out/t-playtest-66-saves/s34-su18-the-sappers`, `s33-su18-the-horde`; the picture `out/t-playtest-66-shots/round-the-hill.png` and the clip `clip-battle-in-the-rye.webp`.

## Progress

**The page to pick from:** [Names over a fight: four ways](../../reports/designs/2026-12-30-names-over-a-fight.html). Pictures from the game's own renderer, one moment a scene, today beside each way. Nothing in the game has changed.

- **A. One card beside the crowd** (my pick): "26 goblins", then the dangerous ones by name and number. It takes the free place nearest the crowd and covers nobody.
- **B. A strip of signs:** crown, staff, keg, pick, bow, axe, each with its count.
- **C. Names only under the pointer:** nothing over a crowd; the names of the tile pointed at.
- **D. Small names that fade:** small see-through letters, fainter where blows fall.

In all four a crowd is four or more raiders within four tiles of one of them. Fewer keep today's names. Beasts and thieves have no name today, in none of the ways either.

**The code of the four ways** is on the throwaway branch `t-name-mockups-code`, never to be merged: `src/ui/graphical/crowd-names.ts`, and `scripts/name-all.sh` for the pictures.

**How it works today:**

- Only raiders have a name over them: the members of a raid, a siege, bandits or a sprung ambush, on the level in view, out of a cage (`raidersShown`, `src/ui/raid-lines.ts:497`; the list `RAIDER_PURPOSES`, line 607). Our dwarves, animals, beasts and thieves have none.
- `layTags` (`src/ui/graphical/banner.ts:125`) sets them out, nearest the middle of the map first, an artifact's bearer before all. A name that would meet one of its own kind, or lie on the row next to it, is counted on that one ("goblin warrior x12"). Otherwise it goes up to two rows up or down (`RAIDER_TAG_STACK_ROWS`, line 40), and with no row free it is left out.
- `drawTags` (line 232) draws them, last of all over the map, in graphics only. Nothing looks at who stands under a name, or at the fight. That is why they pile up.
- The rule is in [24 › The alert moment](../02-systems/24-ui-and-input.md).

**When A is picked:** the card must keep its side of the crowd while the fight moves, and crowds must not split and join from tick to tick; the trial works each frame out afresh. A captain with an artifact must keep its name. The bottom line already names whoever the pointer is on. Then the rule in 24, a legend line in Help, a test and the picture `gui-alert`.

**Seen again** ([play-test 76](../../reports/audits/2027-01-01-playtest-76.md)): the siege of 64 at the gate and the horde of 34 in the corridors, each under some twenty names. `out/t-playtest-76-shots/038-siege-gate.png`, save `32-sp22-y5-the-horde-is-here`.
