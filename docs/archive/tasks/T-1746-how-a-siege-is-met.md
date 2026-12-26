# T-1746 — Nothing says how a siege is met

**Closed:** 2026-12-26.

**Source:** [play-test 52](../../../reports/audits/2026-12-26-playtest-52.md), finding 2 · **Kind:** words, and one fault of the panel · **Severity:** high: it is the largest event of the game, and its two worst plans look sensible · **Size:** S to M · **Needs:** [T-1745-six-traps-and-an-open-door](T-1745-six-traps-and-an-open-door.md) first for the line on traps · **Status:** open

## What was seen

- **Soldiers at the head of the stair, in the open:** all 13 dead, four tries of four. Nothing had advised against it.
- **Archers at slits right beside the passage:** all four dead, four tries of four. The build note that warns of it is cut at "but a raider who stan»", with half the screen empty below. The hint with the whole advice comes when the first fortification is already placed.
- Help has a page "Shutting the hall" without the words siege, slit, archer, ram or picklock.
- That a ram and trollkin take no stair is said only when the siege stands before the door.

## Cause

- `BUILD_NOTE_ROWS` is 3 (`src/ui/panels/build.ts:158`, used at 1103); the note is `ui.build.note.fortification` (`src/ui/strings.ts:1822`).
- `hint_fortify` waits for `fortificationPlaced` (`src/ui/hints.ts:180`).
- `ui.help.later.shut.*` (`src/ui/strings.ts:3062–3064`) has two rows.
- `hint_troll` (`src/content/strings.json:327`) speaks of doors only.
- The alert `announce.raid_shut_out` (`src/ui/strings.ts:4802`) is cut on its card when it gives two reasons.

## The words

**The build note, all of it shown** (five rows, or as many as it needs):

> Shoot through it from beside it. Not beside the raiders' path: whoever stands on the other side shoots back as well as you do. Leave a ditch or two tiles of floor between, or build it one level above.

**A page in Help, Later, "When a siege comes":**

> The warning comes one day before. What takes longer must stand by then: a gate, a ditch, slits.
> Behind a locked door the hall is safe until something opens it. A picklock opens any lock but a metal one. A ram breaks doors and built walls. Neither breaks rock or a raised bridge.
> A ram and trollkin take no stair. A hall whose only way in is a stair never meets them.
> Do not meet a siege in the open. Post the squads inside, behind the traps [m] [s], and let the raiders come to them.
> Goods left outside are taken, and the depot is wrecked.

**With the warning, a second hint, once** (`hint_troll` stays):

> Forty is more than a squad can meet on open ground. Station them inside [m] [s], and bring in what you would miss.

It should give its own number, or none ("A horde is more than …"), as the warning does not tell the exact count.

**The alert, shorter, so that its end is read:**

> The goblins find no way in and turn on what stands outside. Their ram cannot come down the stair.

## Before it goes in

The slit advice is the design's. In play, slits behind a ditch still cost two or three archers, as raiders sat down in the ditch and shot up. Firing down from a level above was not tried. Check both in the arena, so that the page does not promise what does not hold.

## Done when

- The note is read whole at 1920 × 1080 before a fortification is placed.
- Help answers "a siege comes tomorrow, what do I do?" on one page.
- Each sentence of it has been checked against the game.

## Decision

Measured before it was written (`t842_army_arena`, four crossbows, 12 tries each, archers dead of 4):

| Slits | siege of 30, green / trained | siege of 40, green / trained |
|---|---|---|
| right beside the path | 3.7 / 3.7 | 4.0 / 4.0 |
| behind a gap of floor | not run | 4.0 / 3.9 |
| behind a ditch | 0.8 / 0.6 | 2.8 / 1.6 |
| one level above | 0 / 0 | 0 / 0 |

The archers wear iron, but for two cells of the siege of 40: beside the path and one level above, where they were measured in their own clothes only. In their own clothes behind a ditch 3.7 / 2.2 of 4 fall to it. From a level above a siege of 40 still got in and killed everyone in 11 and 8 tries of 12.

- "Two tiles of floor between" was in the draft and does not hold: the raiders walk up to the slit. It is out of the note, the hint and the page.
- **Slits a level above never fired at all.** The wall a slit stands on stopped every shot at what walked below it, though the missile itself flew over. The line of sight now goes the missile's way (16 § Ranged resolution). With that the best advice of the hint is true.
- Slits alone do not hold a siege of 40 behind any of them; the page says where archers stand, not that they win.
- The alert gives what happens first and the reasons after. The hint `hint_siege` names no number.
- The page has six lines, one for the archers.
