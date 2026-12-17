# T-1297 — A kill order for an off-duty squad is taken and nothing happens

**Closed:** 2026-12-16, in 740230814.

**Source:** play-test 20 (`reports/audits/2026-12-16-playtest-20.md`, finding 4) · **Size:** S · **Needs:** — · **Status:** open

## Why

The first hint of the game says "Make a squad in [m] and arm it with iron spears… Order a kill when a beast comes." (`src/content/hints.json`, line 140). The empty Military panel also says "a kill order holds off boars."

A boar came on Day 7 of Spring. The Hearthguard was in Off mode under the Calm alert. I pressed [S-k] and clicked the boar; the graphics-mode pick worked ("boar, Asleep"). The squad then read "Orders kill: a boar" next to "Off duty: at work." (`reports/audits/2026-12-16-playtest-20/kill-order-off-duty.webp`). Nobody moved. Only when I set the squad Active did Eyvind go and kill the boar.

This follows 16 § Squads, where only an on-duty soldier acts on a kill order, and an Off squad is on duty only under an alert. But nothing tells the player. The hint's order of steps ("make a squad… order a kill") leaves the squad in its default mode, Off.

## What to do

Either of these:

- **Say it.** When a kill order is given to a squad that is off duty, the status line says: "The Hearthguard is off duty: the kill waits until you set it to Active [v] or Train [t], or raise the alert." The squad's order line reads "Orders kill: a boar (waits: off duty)".
- **Act on it.** A kill order puts an Off squad on duty until the target is dead, then returns it to Off.

## Spec

- `docs/02-systems/16-combat.md` § Squads (kill orders): what a kill order on an off-duty squad does.
- `docs/04-implementation/ui-screens/panels.md` § Military: the waiting line.

## Tests

- A unit test: issue `kill` to an Off squad under Calm, then check either the waiting line or that the squad goes on duty.

## Decision

Act on it. A kill order given to an Off squad puts it on duty for the kill: its members go as an Active squad's would, and once every kill order it holds is done (each target dead, or the order cancelled) the squad is Off again and they go back to work. The hint's steps then work as they read, and the Military panel says so when the order is given ("The Hearthguard goes on duty for the kill, and back to work once it is done."). Saying it and leaving the squad idle would teach a rule the player then has to undo by hand on every beast.
