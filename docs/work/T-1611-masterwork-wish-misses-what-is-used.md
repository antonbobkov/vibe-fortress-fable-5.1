# T-1611 — "A masterwork, any masterwork" is not met by a masterwork that is put to use

**Source:** [play-test 40](../../reports/audits/2026-12-24-playtest-40.md), finding 5 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

On Summer 1, Year 4, the Thane wished for a masterwork, any masterwork. On Summer 25: "Mette Boarspark has created a masterwork bed." On Autumn 1: "The Thane wished for a masterwork, any masterwork, and did not get it." The bed had gone straight to one of 15 places that waited for one. In winter he wished for it again. All that time a soldier of the hall wore Goldtongue, a masterwork helm that **the Thane himself had made** that spring.

## Why

`whim_masterwork` is a `stock` row (`content/whims.json`): it counts units that lie in stock at the moment it looks. Beds that wait for a bed take it at once.

## How to reproduce

Load `24-y4-su` in `out/t-playtest-40-saves/`, order 15 beds with 15 places waiting, and play to Autumn 1.

## What to do

- A masterwork made by a dwarf of the hall during the wish's season meets it when it is made ("The Thane has seen Mette's bed. It will do."), whatever becomes of it.
- When the wish is drawn, a masterwork that is worn, borne or built counts as one the hall has.

## Done when

A test makes a masterwork bed that is built at once, and the wish is met.
