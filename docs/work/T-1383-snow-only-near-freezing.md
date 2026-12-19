# T-1383 — Snow falls only near freezing; rain above

**Source:** the owner's decision, 2026-12-19 (decisions page), on the [fun-features](../fun-features.md) row "Snow at 10 °C" · **Size:** S · **Needs:** — · **Status:** open

## Why

Snow fell at 10 °C on Autumn 3. The weather drew `snow` without looking at the temperature.

## What to do

- The `snow` state needs the air at about 2 °C or colder. Above that, the same draw is rain (or a storm).
- Snow already lying melts as now.
- Check the four climates (temperate, desert, wetland, cold) across a year: no snow above the threshold, and snow still falls in a cold winter.
