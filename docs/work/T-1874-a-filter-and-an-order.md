# T-1874 — In Stocks, an order under a filter reaches what the filter hides

**Source:** [the hunt in the panels](../../reports/audits/2026-12-29-faults-panels.md) · **Kind:** proposal · **Severity:** low to medium · **Size:** S · **Needs:** the owner's word · **Status:** open

With "oak" typed in the find of Stocks, the row *logs* shows the oak logs and their count. `[f]`, `[S-d]` and `[S-m]` on that row still go to every log of the hall: the order is by kind, and the kind has no filter. The status line now counts all that was forbidden, so the player can see it after the fact ("log forbidden: 61 units." where the row said 12), and the row of like stacks (*oak log ×12*) does what it says. The pick for the depot (`[t]`) goes by the filter: only what is shown is picked. So two keys on one row mean different things.

Proposed: with a filter typed, the three keys take what the row shows, as `[t]` does, by the stacks' ids. For it: what one sees is what one orders. Against it: an order by kind is one command and this one is as many as there are stacks; and an order by kind is what the panel's document says today, so somebody may be used to it.

**Check:** a unit test: two woods, "oak" typed, `[f]` on *logs*: the pine is still free, and the notice counts the oak alone.
