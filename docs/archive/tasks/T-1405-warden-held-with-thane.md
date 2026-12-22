# T-1405 — A Warden who is also the Thane gives no training bonus and leads no squad by default

**Closed:** 2026-12-22, in bd0cce1de.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** bug, minor · **Size:** S · **Status:** done

## Why

10 § Titles: a dwarf may hold several titles; "The singular `Title` component caches the first held role in title-table order, while `dwarves.titles(id)` returns them all"; the Warden gives squads `WARDEN_TRAINING_BONUS_PERCENT` (25%) more training experience and is the default squad leader.

`hasWarden` (`src/systems/combat/training.ts`) looks only at the cache: `title?.title === 'warden'`, and the squad leader default (`src/systems/combat/squads.ts`) does the same. When the Thane (earlier in the title table) is also made Warden, the cache says `thane`, so the fortress trains at 54 xp a session instead of 67, and squads get no default leader. A small fortress that gives both titles to its one good dwarf meets this.

No test covers `hasWarden`; the 25% sits in 10's mirror test only as a value.

## What to do

Ask the dwarves reader (`titles(id)` or a holder lookup for `warden`) in both places.

## Spec

- `docs/02-systems/10-dwarves.md` § Titles (already right).

## Tests

A unit test: a dwarf holding Thane and Warden: a sparring session grants 67 xp; a new squad's leader is that dwarf.

## Decision

(t-mood-numbers, 2026-12-22.) As the file says: `wardenOf(ctx)` (`src/systems/combat/training.ts`) asks 10's `holder('warden')` and falls back to the cache only without 10's reader; the training bonus and the first squad's default leader use it. 10 § Titles now says both ask the holder record.
