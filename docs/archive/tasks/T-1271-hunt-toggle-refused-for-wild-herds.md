# T-1271 — Wild yaks and reindeer cannot be marked for hunting: "Refused: no such species"

**Closed:** 2026-12-16, in 7e1206e14.

**Source:** play-test 18 (`reports/audits/2026-12-16-playtest-18.md`, finding 5) · **Size:** S · **Needs:** — · **Status:** open

## Why

On the tundra the only big game in the first year was:

- a herd of three wild yaks (later all lying unconscious from frostbite);
- reindeer (three arrived in Winter);
- elk and mammoths.

In Animals › Wild, `[h]` on "yak ×3" shows "! Refused: no such species" (`reports/audits/2026-12-16-playtest-18/hunt-refused.webp`).

The cause is in `src/systems/foraging/index.ts`, `applyCommand`:

```ts
if (row === undefined || row.factionDefault !== 'wild') return reject('not_found');
```

Yak and reindeer are domestic kinds (`factionDefault` not `wild`) that also live in wild herds. So the panel lists them under Wild and offers `[h]`, and the command refuses them. The reason "no such species" is also wrong: the species is right there in the list.

`09` § Hunting says the huntable species are the ones the player has toggled on. It does not exclude domestic kinds that are wild on the map.

## What to do

- Accept `SetHuntable` for any species that has wild members on the map (or any species whose row can be wild: `wildBiomes` or spawn rows), not only rows with `factionDefault: 'wild'`. Hunting still targets wild members only, never the hall's own animals.
- If a species truly cannot be hunted, the panel should not offer `[h]` on its row, and the refusal should say why ("yaks can only be slaughtered at a pasture").

## Spec

- `docs/02-systems/09-hunting-gathering-fishing.md` § Hunting: the toggle covers every species with wild members; tame members are never quarry.

## Tests

- A unit test: `SetHuntable { species: 'yak', on: true }` is accepted, and a hunt job is produced for a wild yak and not for a tame one.

## Decision

- `SetHuntable { on: true }` is accepted for a species whose row is wild, that has a `herd` row (reindeer, camel), or that has a wild member on the map now (the `frostmarrow` yak, which spawns wild from a domestic row). Turning a species off is always accepted. Only `wildList()` members are quarry, so tame yaks are never hunted.
- A species with none of these is refused `precondition_failed`, worded "none of that species lives wild here; tame animals are slaughtered, not hunted". The Wild tab lists only species with wild members, so its `[h]` is never refused that way; no panel change was needed.
- The default huntable set is unchanged (wild rows only): reindeer and yaks start off and the player turns them on.

## Progress

Done on branch `t-pt18-hunt`: code, spec (09 § Hunting), test in `test/unit/foraging/t1267-hunt-kill-or-escape.test.ts`.

Gates: CI 49900901346 green (unit 7218, e2e 64). Paired sweep 49897490763 against master base 49894442562 (default shifts, no env): pass (deaths +6.25, +1.35 noises; living -6, -1.37 noises; 7 of 80 timelines moved). Golden world hashes and render goldens unchanged.
