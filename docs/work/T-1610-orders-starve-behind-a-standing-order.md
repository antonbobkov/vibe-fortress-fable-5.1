# T-1610 — An order below a standing order of the same workshop may never be made, and only says "queued"

**Source:** [play-test 40](../../reports/audits/2026-12-24-playtest-40.md), finding 4 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

On Spring 22, Year 4, I ordered eight fine meals. On Winter 1 I ordered 16 more, for the midwinter feast. On Winter 13 both still said "queued", and not one had been cooked in three seasons. Above them stood "≥30 Easy meal", which a hall of 60 never lets its one kitchen fill: it eats them as fast as they are cooked. The feast needed 60 good meals and had none.

The order's own page says "Queued: it waits its turn for the workshop and a free worker." It sounds like a matter of hours.

The feast failed the winter before for a like reason: 26 chairs said "queued" for days, and turned out to have "stone out of reach".

## Why

A workshop takes the first order of its list that can be made (`12` § Operation). A standing order that is never filled is always the first.

## How to reproduce

Load `28-y4-wi13` in `out/t-playtest-40-saves/` and open Orders [o].

## What to do

- Say what it waits for: "behind Easy meal (≥30), which is never full", and "[S-↑] moves it up". After a day of waiting, not at once.
- A `once` order comes before a standing one of the same priority. A player who orders a thing now wants it now.
- The feast's page has a line for each thing that is missing; a key there that orders it at the head of the list would spare a hall this.

## Done when

In the save, the eight fine meals are cooked within a few days with no change to the list, or the page says why they are not.
