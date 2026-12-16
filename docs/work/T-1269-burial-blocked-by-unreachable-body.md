# T-1269 — A body no one can reach waits for burial for ever; the alert says only "coffins are free"

**Source:** play-test 18 (`reports/audits/2026-12-16-playtest-18.md`, finding 3) · **Size:** S · **Needs:** — · **Status:** open

## Why

The Thane drowned in cavern 1's lake at (54,49,z17), under the hall (see the channel finding). Her body sank and became a skeleton at the bottom. Nobody can reach it: the lake is deep, and the only way down is the shaft she fell through.

After her death I ordered a coffin and zoned a tomb, as the alert asked. From Summer 19 on, the alert read:

- "1 dead dwarf waits for burial: 2 coffins are free. (2 days)"
- … "(44 days)" on Winter 5 (`reports/audits/2026-12-16-playtest-18/unburied-44-days.webp`)
- … "(72 days)" on Spring 5, Year 2

In Jobs, "Bury coffin" stayed "waiting". All that time the `unburied_dead` thought stood for every dwarf: "I have nothing to do. The dead lie unburied. I am thirsty."

`15` § The unburied dead gives `announce.unburied.free` for the case where "something else holds the burials back (no path, no hauler, a forbidden body)". The line does not say which one. A new player who has built the coffins has nothing left to do, and no way to tell that the body is out of reach.

## What to do

- When every free coffin's burial is blocked because the body has no path, say so and point at it: "1 dead dwarf waits for burial: Ingrid Shaletongue lies where no one can reach (54,49,z17)." Add `[Enter] go there`, and keep the other causes ("forbidden", "no hauler") as their own lines.
- Decide whether a body no one can reach for N days should count as lost, as a corpse eaten by a predator does (`15` § Grief and burial), or keep the thought until the player builds a memorial slab. The memorial slab already ends it, and the line could suggest one: "… or carve a memorial slab [b > Furniture]."

## Spec

- `docs/02-systems/15-happiness-and-morale.md` § The unburied dead: name the reason when it is "no path", and suggest the memorial slab.

## Tests

- A UI test: with a dwarf corpse on a tile with no path and a free coffin, the standing alert names the body and "no one can reach".
