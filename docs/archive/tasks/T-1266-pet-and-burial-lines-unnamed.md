# T-1266 — The pet and burial lines name nobody

**Closed:** 2026-12-16, in 4208a036f.

**Source:** play-test 19 (`reports/audits/2026-12-16-playtest-19.md`, finding 5) · **Size:** S · **Needs:** — · **Status:** open

## Why

Two of the log's warmest moments name no one.

- **A pet adopts a dwarf.** The log says "A pet has adopted a dwarf." (`announce.pet_adopted`, `src/ui/strings.ts` line 3057). The spec gives "The cat has adopted Ketil Ironvein" (08 § Player-facing behavior, Announcements). At Silverstair 9 of 13 cats are pets; the log names none of their dwarves (`reports/audits/2026-12-16-playtest-19/pet-line-unnamed.webp`).
- **A dwarf is buried.** The log says "A dwarf has been laid to rest." (`announce.buried`, line 3025). When the second and third tombs opened, seven of the hall's dead were buried in one day and the log folded them into "A dwarf has been laid to rest. x7" (`reports/audits/2026-12-16-playtest-19/burials-unnamed.webp`). Helga Ashhold, who starved behind a locked door, was buried with no name. 14 § Burial gives the `Buried` note no text.

The thoughts name the act ("+5 Laid a friend to rest." ×35), so the hall clearly cares. The log should say who.

## What to do

- `announce.pet_adopted`: "The cat has adopted Ketil Ironvein." (species and dwarf), as 08 says. A named pet goes by its name.
- `announce.buried`: "Helga Ashhold has been laid to rest in Tomb #2." (the dead dwarf, and the tomb when there is one). Several on one day can merge as other notes do ("Helga Ashhold and 6 others have been laid to rest.").
- The focus of each line is the pet or the coffin.

## Spec

- `docs/02-systems/14-buildings-and-rooms.md` § Announcements: give `Buried` its text.
- `docs/02-systems/08-animals-and-domestication.md` already has the pet text; no change.

## Tests

- Unit: an adoption names the species and the dwarf; a burial names the dwarf and the tomb.
- `npm run strings:check` passes with the new templates.
