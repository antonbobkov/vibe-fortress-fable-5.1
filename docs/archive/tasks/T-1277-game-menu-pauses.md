# T-1277 — Decide: the game menu pauses the fortress

**Closed:** 2026-12-16, in 43e513d94.

**Source:** play-test 19 ([`reports/audits/2026-12-16-playtest-19.md`](../../../reports/audits/2026-12-16-playtest-19.md), Noted, not filed: "The game menu does not pause", decide) · **Size:** S · **Needs:** — · **Status:** open

## Why

The play-tester saw the simulation run on behind the Esc menu ("Helga's ordeal ran five days while I had it open") and noted that the spec does not say the menu pauses.

## Decision

The owner's: **opening the menu pauses the game, and closing it restores the speed the player had.**

What the code did: `openGameMenu` already set the speed to 0 and kept the speed it had; `Resume`, `Esc`, a panel letter and the pause and speed keys (T-1245) gave it back. Settings and Load from the menu came back to it paused. In a real 1920 × 1080 graphics game (Chromium, `?start=flat-test&embark=default&display=graphics`) the tick stood still with the menu open, through Settings and back, and ran on at the old speed after `Esc`. No path was found that opens the menu without pausing. The likeliest reading of the play-test: since T-1245, `Space` in the menu closes it and acts as on the fortress, so a `Space` meant to pause ran the fortress with the menu gone, and a later `Esc` opened the menu again over a running game.

So the change is the spec, which now says it, and a test that pins every way of closing.

## Spec

- 24 § Game menu: the menu pauses while open; Settings, Load's list and its dialogs keep it paused; closing gives back the speed it had; the pause and speed keys close it and act from that speed.

## Tests

- `test/unit/ui/t-new-game-menu-pauses.test.ts`: through the game's own frame driver, no tick runs while the menu is open, and `Esc` gives back speed 4 and the ticks run; Settings and back keep it paused and `r` gives back the speed; a panel letter gives back the speed, and a fortress paused before stays paused. It fails if `openGameMenu` stops pausing (checked).

## Progress

- Done on branch `t-pt18-notes`.
