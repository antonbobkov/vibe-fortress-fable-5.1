# T-1539 — The drowned rise in a pocket of trees and stand there all night

**Source:** the burying halls played on the final code (`reports/audits/2026-12-23-unquiet-dead-sweeps.md`, run 51522011318) · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open, a proposal

## Why

On 29 of the 124 mist nights no drowned came within 14 tiles of the gate, 18 of them in two forts of sixteen. Some of the mere's shore cannot be left: trees shut it in on the land side, and from the bank there is no step down into the water, for the drowned either. On `three-years-p2-2` the pocket at (49,61) has 15 tiles; on `three-years-p4-1` the shore tile (72,43) is alone. (Both were counted on the map at embark, 96 tiles wide.) `mereShore()` gives those tiles to a rising like any other.

The party's leader decides for all: a leader in a pocket reaches no one, so the party's goal becomes a tile of the pocket. On `three-years-p2-2` at shift 50, day 67, the other drowned had a way to a dwarf out by the gate, and stayed on the shore too. The night was announced, the hall called everyone in, and nothing came.

## What to do

- **Proposal:** the drowned come out only on shore tiles from which the wagon's tile can be walked to; with none, on any shore tile, as now.
- It brings more of them to the gate, so it moves row 8: play the burying hall and the never-burying hall again (32 jobs). The rate now is 0.15 and 0.12 traced deaths a fort a year, against a line of 1.

## Done when

- A shore tile shut in by trees raises no one while another has a way out; a unit test, and the line in 18 § Mist nights.
