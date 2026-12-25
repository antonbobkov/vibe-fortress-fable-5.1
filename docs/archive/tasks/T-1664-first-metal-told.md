# T-1664 — The hall smelts its first bar and nobody says so

**Closed:** 2026-12-25.

**Source:** [play-test 44](../../../reports/audits/2026-12-25-playtest-44.md), finding 5 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

I had wanted metal of our own for 55 days. On Summer 28 the smelter gave the first bars: lead, and **silver**, which I had not expected. The log had not a word. I found out because "Metal 23" had become "Metal 26" in the top row.

It was the same when two months of work made the dining hall grand: "Dining hall #2 has become grand." in grey, between an aurochs and rotting food.

## Why

The first bar is a milestone (`m_metal` in `src/content/milestones.json`, "The first bar was smelted."), and milestones are written down for the Legends only. T-1637 raises the first cavern and the feast, and neither of these.

## How to reproduce

See any hall's first bar. `e-su28` in `out/t-playtest-44-saves/` is the day after: open the log.

## What to do

1. The first bar is told aloud, once per hall, with the dwarf and the metal: "Sigurd draws the first bar from the smelter. It is silver." An alert, with the camera's offer to go there, no pause.
2. The first thing forged likewise.
3. A room that rises to Grand or Royal gets the alert's colour and names the dwarf who did most of the carving.
4. The recipe says what an ore gives: "Smelt galena: lead, and now and then silver."

The wording is new text for the player: show it with T-1637's.

## Done when

A test for the first bar, and for no second line at the second bar.

## Decision

Done as asked, in T-1637's way but for the view: the lines flash and offer the way there, and never pause or move the view, since a bar needs no answer. A smelting that gives two metals names both: `e-su26` now says "Yrsa Forgeheart draws the first bars from the smelter: lead and silver." A hall that had its first bar or its first forged piece before this is told nothing late. A room told as grand before (a chair taken out and put back) is a grey note the second time. The recipe reads "Smelt galena: lead, and now and then silver".
