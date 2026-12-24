# T-1502 — A fighter outside a squad is titled "Axedwarf", where the spec gives its best civilian skill's title

**Closed:** 2026-12-23.

**Source:** hand-back of T-1497, 2026-12-23 · **Severity:** minor · **Size:** S · **Needs:** — · **Status:** open

## Why

[skills-and-professions.md](../../03-content/skills-and-professions.md) titles a dwarf that is in no squad by its best civilian skill. The code takes its best skill of any kind.

## What to do

- Make code and spec agree: the spec's rule, unless a dwarf with only fighting skills would then have no title worth reading. Check epitaphs, the Units list and the embark, which all use the title.

## Decision

Code follows the spec, in both places that make a title (12's `professionOf`, which epitaphs and the lingering use, and the Units list's): outside a squad the best civilian skill, one with a labor, gives it. A dwarf with only weapon skills keeps the weapon's title ("Axedwarf"), which says more than "Settler". In a squad the best skill of any kind counts, as before. The embark shows no titles, only skills.
