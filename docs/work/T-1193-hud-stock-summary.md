# T-1193 — The main screen shows how much food, drink, wood and other key stock is left

**Source:** the owner's feedback of 2026-12-14 · **Size:** S–M · **Needs:** an owner pick of a mock-up · **Status:** open

## Why

The owner (2026-12-14): "on main screen have a summary of remaining food, wood (and other critical resources?)". Today the player opens the stocks panel to see these numbers.

## What to do

First mock-ups (2–4 options, ASCII and graphics mode, 80 columns and the large-text grid), the owner picks; e.g. A: a short line in the top bar ("Food 120  Drink 84  Wood 36  Stone 210"); B: a small corner box with icons in graphics mode and letters in ASCII; C: the same with a warning colour when a count is low (days of food and drink left for the population). Pick which stocks count as key (food, drink, wood, stone, maybe cloth, metal bars, ammunition) and say why. Counts come from the existing stock readers (no new sim work); a click opens the stocks panel. Then build the pick; spec 24 § main screen.

## Spec

`02-systems/24-ui-and-input.md` (main screen layout).
