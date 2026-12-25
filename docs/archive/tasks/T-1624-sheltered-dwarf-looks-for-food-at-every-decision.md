# T-1624 — A sheltered dwarf looks for food again at every decision

**Closed:** 2026-12-25.

**Source:** [the batches' tick cost](../../../reports/audits/2026-12-25-batch-tick-cost.md) · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A dwarf in shelter that wants food or drink looks for it inside the shelter first (`leaveShelterForNeed`, [10](../../02-systems/10-dwarves.md) § Behavior selection). When nothing is found, `Activities.start` sets no time to look again: it does so only for a want-level need searched for without a limit on where. So the dwarf looks at its every decision. In a hall that was falling to a siege (three-years-p2-2, day 336) that was up to twice a tick over the hall, and 98% of the looks found nothing. T-1595 made a look four or five times cheaper; the looks are still made.

## The choice

- **Leave it.** A falling hall now costs about 7 ms a tick on the mean and 80 to 90 at the worst (p2-2, day 336, on GitHub), against 12 and 180 before T-1595.
- **A pause** (`NEED_RETRY_TICKS`, or a shorter one) after a look inside the shelter that finds nothing. Cheaper, but it changes worlds: a dwarf would miss a meal carried in during the pause, and a pause must not hold back the look outside at a critical need.

The first is recommended until a slow siege is seen in play.

## Decision

2026-12-25 (orchestrator): left as it is. The look is cheap since T-1595; a pause after a failed one would change worlds for little.
