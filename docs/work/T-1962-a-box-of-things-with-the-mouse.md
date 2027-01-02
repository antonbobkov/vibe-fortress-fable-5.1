# T-1962 — Marking a box of things wants the Shift key

**Source:** [play-test 77](../../reports/audits/2027-01-02-playtest-77.md) · **Kind:** interface · **Severity:** low to medium · **Size:** S · **Needs:** the owner's pick of the tool, with mock-ups; Labors' column heads picked (2027-01-01) · **Status:** open

With no tool in the hand, `Shift` + drag draws a box over things on the floor, to forbid, dump or send them to the depot. In graphics a drag without `Shift` moves the map, so with the mouse alone there is no way to do it. One thing at a time works, by its own page.

The same key is the only way to ten at a time and to switch a whole column of Labors.

**Proposed:** a tool in Designate, `Items`: draw a box as with any other tool, and the row of actions (forbid, dump, melt, depot) comes as after `Shift` + drag. For Labors, a click on the column's head.

**Done when:** loot after a fight can be sent to the depot with the mouse alone in four clicks or fewer; unit test.

## Progress

- **Done, Labors:** a click on a column's head switches the labor for everyone, or for the marked dwarves, as `Shift`+click did; the head's tip says so. The quick panel's heads did it already, and its foot now says it. Test: `test/unit/ui/t1962-labor-column-heads.test.ts`.
- **Waits for the owner's pick:** the `Items` tool in Designate. The mock-ups are in `out/t-mouse-mockups` of the main checkout, their code on the branch `t-mouse-mockups-code`.
