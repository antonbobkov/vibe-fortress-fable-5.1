# T-1301 — "Armed 2 of 2 · no axe" for a squad holding spears reads oddly

**Closed:** 2026-12-16, in 740230814.

**Source:** play-test 20 (`reports/audits/2026-12-16-playtest-20.md`, noted: gear for an axe squad) · **Size:** S · **Needs:** — · **Status:** done in the commit that adds this file

## Why

The Warband's squad was set to axes. The first hint asks for iron spears; the player made them, the members took them up, and the squad read "Armed 2 of 2 · no axe: Eyvind F., Otta M.", which sounds as if they hold nothing.

## Why it happens

The armed line lists the members whose weapon is not of the squad's chosen class (`[w] weapon`). The squad still asked for axes, and spears are another class. The rule is right; the words were not.

## What was done

The part now reads "not the axe its gear asks for: Eyvind F., Otta M.", and `panels.md` § Military says that the squad's `[w] weapon` row names the class and changes it. Test: `test/unit/ui/t1295-t1299-pt20-fixes.test.ts`, "T-NEW armed line names the gear class".
