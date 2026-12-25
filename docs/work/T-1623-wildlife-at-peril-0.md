# T-1623 — Wild animals still kill in an unarmed hall at peril 0, and two may come in one month

**Source:** T-1574's measurements, 2026-12-24 · **Size:** S · **Needs:** T-1574 · **Status:** open

## What was measured

Run 51709243480: a careful year in each of the 14 biomes, eight seeds an arm, with no armed party about and the dwarves kept fed (`test/perf/t1574_monsters.test.ts`, `biomes`).

- **Deaths at peril 0.** 0.56 ± 0.11 dwarves a hall-year with the later animals, 0.55 ± 0.14 without them. The later animals are not the cause: the wolf, the boar, the snow leopard and the crocodile are. The line was 0.083. These halls keep no squad.
- **Two in a month.** At peril 3 the taiga has 4.2 ± 0.2 dangerous arrivals a year; the line was 4, and the difference is one standard error. A new species waits for an old one's quiet spell, but an old one does not wait for a new one's (08 § Habits, *One quiet spell*), so in five of eight halls a warg pack and a wolf pack or a bear came within nine days of each other.

## What to do

1. My pick: at peril 0 a wild animal that attacks a dwarf breaks off after its first wound, as a beast let be does (18 § The ground a beast keeps). It stays a fright, and an unarmed hall loses close to nobody.
2. My pick: one quiet spell for both, the old species held back too. It moves the later rolls of worlds that have fauna, so goldens change; do it together with another change that re-records them.

## Done when

The same run gives under 0.083 deaths a hall-year at peril 0, and no biome is over 4 arrivals a year.

## Decision

2026-12-25 (orchestrator): both. A region at peril 0 is a quiet one, and an unarmed hall should lose close to nobody there; the fright stays. One quiet spell for all dangerous animals, old and new.
