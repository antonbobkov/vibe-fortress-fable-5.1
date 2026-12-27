# T-1791 — The tutorial ends with a door that cannot be hung

**Source:** [play-test 57](../../reports/audits/2026-12-26-playtest-57.md), finding 3 · **Kind:** usability · **Severity:** middle · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

The tutorial's last box: "The hearth is lit. This is a deepholm now, and it is yours. A door for it comes next". I tried at once: "Refused: Door needs walls on two opposite sides."

- Step *dig* has the player cut a room of five by five "right beside open ground". It is open to the meadow along a whole side.
- The hearth's room is entered by the stair in its corner.

Neither can take a door, and nobody says what can: a passage one tile wide. In the next game I dug one, because the refusal had taught me. It then paid for itself: the first goblin raid stood before that door.

## Cause

`tutorial.dig` in `src/content/tutorial.json` (and `strings.json`), `ui.tutorial.done` in `src/ui/strings.ts`, `ui.build.rule.floor_between_walls`.

## What to do

1. Step *dig* asks for a way in first: "Dig a passage one tile wide and three long into the hill, and a room of five by five behind it. One tile wide, it takes a door."
2. The refusal says what to do: "Door needs walls on two opposite sides: hang it in a passage one tile wide."
3. The last box names the tile: "A door in the passage comes next: [b], door, and in its panel Lock on alert."
4. After the tutorial has been played from the menu, New world does not ask "Is this your first fortress?" `startTutorial` in `src/app/game.ts` does not set `tutorialOffered`; only the question itself does.

## Tests

- The tutorial's test walks the new step, and a door is accepted in the passage it asks for.
- Tutorial from the menu, then New world: no question.
