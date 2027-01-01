# T-1932 — ASCII: black squares in the snow, a sea of rock, and a question on a black screen

**Source:** [play-test 74](../../reports/audits/2027-01-01-playtest-74.md) · **Kind:** look, for the owner to pick · **Severity:** medium · **Size:** S each · **Needs:** the owner's pick · **Status:** open

## What was seen

1. **Snow.** Snow colors the ground of a tile, but a tile with a flower, a bush or a stump keeps its black ground. On Day 7 of the first winter the meadow was full of black squares, more than two hundred on one screen, and I took them for holes. A zone's color does the same round plants: a pasture in a cave is a green slab with black squares.
2. **The frozen sea** is drawn `▒` in slate, the sign of a wall of rock. I took it for a cliff. Before the frost it was `≈` in blue.
3. **A yes/no question** replaces the whole screen with black. In graphics the game stays behind it, dimmed. "Move all 2 grazers to Pasture #3?" cannot be checked against the pasture any more.

![Left: snow, plants and the frozen sea as they are. Right: the mock-up](../../reports/audits/2027-01-01-playtest-74/snow-and-ice-now-and-mockup.webp)

![Left: the question as it is. Right: the mock-up, the screen behind it dimmed](../../reports/audits/2027-01-01-playtest-74/question-now-and-mockup.webp)

## What could be done

| Point | Proposal | Against it |
|---|---|---|
| 1 | A plant on snow or on a zone's color takes that ground, its own color a third darker | Yellow flowers on white are weaker than on black |
| 2 | Ice in pale blue with the water's sign | A new color in the palette |
| 3 | The screen behind a question stays, at under half its brightness, as in graphics | None found |

I would take all three. The mock-ups are painted over pictures of the game, nothing is built.

## Done when

The owner has picked; the picked ones are in the game; on the winter save `out/t-playtest-74-saves/05-wi1-y1` no plant on snow has a black ground; the golden pictures that change are listed.
