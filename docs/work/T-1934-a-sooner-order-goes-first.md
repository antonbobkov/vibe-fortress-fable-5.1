# T-1934 — An order set to a sooner priority still waits its turn in the workshop

**Source:** [play-test 74](../../reports/audits/2027-01-01-playtest-74.md) · **Kind:** rule that surprises · **Severity:** medium · **Size:** S to M · **Needs:** a decision on the rule · **Status:** open

## What happened

In the first winter I ordered 8 fine meals for the feast and pressed `[p]` three times, to priority 2. They waited 13 days in the only kitchen, behind a standing order at priority 5, and the feast was held with no good meal. The Orders panel did say what they waited behind.

By the rule (12 § Operation, § Work orders, *Turns*) a workshop goes through its orders in list order, and the priority is only that of the job it makes: it says how soon a dwarf comes, not which order the workshop takes. A player who reads "priority 2" above "priority 5" expects the other.

## Proposal

A workshop takes the runnable order of the soonest priority first, and keeps the turns of today among orders of one priority. With every order at the priority it starts with, nothing changes, so halls that never press `[p]` play as before.

Against it: a standing order at a sooner priority could starve the rest of a workshop. A standing order that has had its turn lets one other order through, as now.

Smaller, if the rule is to stay: the line that `[p]` writes says "Comes sooner to the dwarves. The kitchen still takes its orders in turn: [S-↑] moves it up."

## Done when

A `once` order raised above a standing one is the next the workshop starts; a test holds that orders of one priority keep their turns; 12 says so; a paired sweep shows no change in halls that set no priority.
