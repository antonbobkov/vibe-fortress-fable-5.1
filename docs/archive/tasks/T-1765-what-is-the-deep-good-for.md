# T-1765 — Nothing says what the deep is good for

**Closed:** 2026-12-26.

**Source:** [play-test 53](../../../reports/audits/2026-12-26-playtest-53.md), finding 5 · **Kind:** words · **Severity:** medium: a new player would seal the best place on the map · **Size:** S to M · **Needs:** nothing · **Status:** done

## What was seen

Everything the hall lacked lay down there: wood, flux, iron, silver, silk, 400 meals, light. **Not one place said so beforehand.** Help › Later › Caverns has two sentences, both of danger. I knew of the silk and the lanternwood from the project's own lists.

| I looked at | It said | It could say |
|---|---|---|
| a cavern tree | "Stalk fern tree" | "wood, as any tree" |
| a lanternwood tree | "Lanternwood tree" | "its wood shines, also as a chair. It does not grow again" |
| a spider's web | the floor under it | "web silk: a Gather zone over it" |
| dimcap, sweetroot, cavewheat patch | the name | "food; sometimes its seed, for a farm without sun" |
| sporecloth | the name | "cloth, for beds and the hospital" |
| Threats, a sealed cavern | "2: sealed" | how deep. My shaft went past it unseen, and I then searched sixteen days with a blind tunnel |

The one good hint, "A glowcap patch: gather it [d g] for glowcap and, sometimes, its seed", shows how short it can be.

## What to do (own pick)

- **Look says one use**, for each plant, tree and web of the caverns, from the content rows. Not in the list of tiles, only in the line of Look.
- **Help, one sentence more**, before the dangers: "Wood, food, silk and ores that the surface lacks lie down there, and there is a wood that shines."
- **A hint on the first web seen**, as with the glowcap: "Webs are silk: a Gather zone [z] over them. She who made them may be near."
- **A depth for the next one**, once the one above has been seen: "2: sealed, some six levels under the first". A miner knows by the sound.

## How to reproduce

`A03-spider`, `A05-au7` (webs) and `A15-lantern` (grove) in `out/t-playtest-53-saves/`; Look [k].

## Done when

A player who looks at each thing once knows what to do with it.

## Decision

Done, as picked:

- **Look** (`useLine` in `src/ui/panels/look.ts`) gives one line under a tree, a plant or a web of the caverns, from the content rows: what it yields, and whether it comes again. An oak says nothing more than before.
- **Help › Later › Caverns** begins with the sentence of the task. Three sentences now.
- **The hint** `hint_web`, on the first web seen: "Webs are silk: draw a Gather zone [z] over them. She who spun them may be near."
- **Threats** gives the depth of the next cavern once the one above it has been seen: "2: sealed, its floor some 7 levels under the last". Ground to ground, as a shaft is dug; the number is the bands' own.

Test: `test/unit/ui/t1765-what-the-deep-is-good-for.test.ts`: every plant and tree of the caverns in the content has its line, so a new one without a word fails it.
