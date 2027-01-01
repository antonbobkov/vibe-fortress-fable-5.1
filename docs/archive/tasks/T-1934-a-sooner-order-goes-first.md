# T-1934 — An order set to a sooner priority still waits its turn in the workshop

**Closed:** 2027-01-01.

**Source:** [play-test 74](../../../reports/audits/2027-01-01-playtest-74.md) · **Kind:** rule that surprises · **Severity:** medium · **Size:** S to M · **Needs:** a decision on the rule · **Status:** done

## What happened

In the first winter I ordered 8 fine meals for the feast and pressed `[p]` three times, to priority 2. They waited 13 days in the only kitchen, behind a standing order at priority 5, and the feast was held with no good meal. The Orders panel did say what they waited behind.

By the rule (12 § Operation, § Work orders, *Turns*) a workshop goes through its orders in list order, and the priority is only that of the job it makes: it says how soon a dwarf comes, not which order the workshop takes. A player who reads "priority 2" above "priority 5" expects the other.

## Proposal

A workshop takes the runnable order of the soonest priority first, and keeps the turns of today among orders of one priority. With every order at the priority it starts with, nothing changes, so halls that never press `[p]` play as before.

Against it: a standing order at a sooner priority could starve the rest of a workshop. A standing order that has had its turn lets one other order through, as now.

Smaller, if the rule is to stay: the line that `[p]` writes says "Comes sooner to the dwarves. The kitchen still takes its orders in turn: [S-↑] moves it up."

## Done when

A `once` order raised above a standing one is the next the workshop starts; a test holds that orders of one priority keep their turns; 12 says so; a paired sweep shows no change in halls that set no priority.

## What was done (1 January 2027)

A workshop takes the runnable order of the soonest priority first. Among orders of one priority the turns are those of before. A standing order that has had its turn lets one other order through, whatever its priority; so does an order whose job is set aside (kept out, or at a place of death). A standing order that the hall lives by (food or drink short, or a planned workshop waits for the piece) keeps its place. The Orders panel says "A sooner priority goes first: [p] priority." of an order that waits behind one.

- In the play-test the fine meals waited behind a study, not behind the standing order: a study is a `once` order, and two of those went in list order. The rule mends both.
- Every order the game makes itself (coffins, hospital supplies, "make one", the builder's, melting, studies) starts at priority 5, as a player's does, so none of them goes before or after another that did not before.
- Rune vials: a thing at the same or a sooner priority goes before a study, and a study raised above it goes first: the two rules agree.
- Checked by hash: the reference fortress (80 dwarves, twelve workshops with orders and six orders more, all at priority 5), three days, is the same on the commit before and on this; with one order raised it differs. The long halls' script does set priorities, so they are played anew; no sweep was run for this task.
- Cost: an order let through whose job nobody takes gives way after 100 ticks, so a standing order that is never full can lose up to that much a piece.

Tests: `test/unit/workshops/t1934-sooner-order-first.test.ts`, five of eight fail without the change.
