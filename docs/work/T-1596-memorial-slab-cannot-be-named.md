# T-1596 — A memorial slab cannot be given a name, so a lost dwarf never rests

**Source:** [play-test 39](../../reports/audits/2026-12-24-playtest-39.md), finding 1 · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A wolf ate the body of a dead archer, and he came back as a ghost. The log said "Gloin Runepick has not left, body lost. A memorial slab [b > Furniture] or the wish in Look gives rest." Look said the same: "A coffin, or a name on a slab" and "Body lost: only a slab will do".

I ordered a slab, a mason made it, and I set it in the hearth hall. Nothing happened. Nobody was named on it, and nothing on the screen said so. The order page offers "Memorial slab (for a dead dwarf)" with a count and a material and no name. The slab's own page says "Slate · built" and no more. The ghost stayed until Spring 5, at -1 to everyone, and went when his other wish was met.

## Why

The rules are there (`14` § Burial: "a slab names its dwarf through its work order"): `AddWorkOrder` takes `memorialDwarfId`, the craft puts it on the slab, and `buildings.memorialEligible` says who may be named. Nothing in `src/ui` sends the field or asks that reader. So every slab a player makes is blank, and a dwarf whose body is lost can only be laid to rest by its own wish. The same goes for the bones that the unburied-dead lines send to a slab.

## How to reproduce

Load `A14-revenge` in `out/t-playtest-39-saves/` (Winter 26). The blank slab stands at (35,44,z24); Units [u] lists the ghost under "The lingering". Try to order a slab for him.

## What to do

- The order page for a slab asks who it is for, from the dead who may be named. With one such dwarf, it is chosen already.
- A slab with no name says so on its own page, with what to do. Best: let a name be cut into a blank slab that stands or lies in stock, so that a slab made before this is not wasted.
- The order's row and the slab's page say the name.
- The line in the log stays as it is; it is then true.

## Done when

A player who does what the log line says lays a ghost to rest whose body is lost, by mouse and by keys, and a test does the same through the panel.
