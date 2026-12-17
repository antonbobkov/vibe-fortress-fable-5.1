# T-1336 — Grazers starve every winter, and the warning comes once, late, and with no way out

**Closed:** 2026-12-17, in 41b390da2.

**Source:** play-test 24 (`reports/audits/2026-12-17-playtest-24.md`, finding 2) · **Size:** M · **Needs:** — · **Status:** open

## Why

08 § Pastures is clear that outdoor grass does not feed a herd in winter: "Move retained grazers to a walkable cave-loam pasture with unsnowed cave moss … before surface feeding stops, or reduce the herd." Animals don't eat stored fodder or food. That is a fine rule. But a player never hears it, and the alerts come too late to act on.

What I saw at Brambleford (temperate, winter −3 to −8 °C):

- **Year 1.** The first word about the herd was "The sheep is starving." on Summer 24, when pasture #1 was already at 3 grass. Nothing came at "hungry" or while the grass ran down. Through winter the goats and sheep showed starving in the Animals panel from Winter 6 to Winter 28 with no further line. The announcement is once per animal per season, as specified.
- **Year 2.** The same, and a goat and a sheep starved to death on Winter 16. Food stood at 384–500, most of it rotting (see the rot finding).
- **Year 3.** Pasture #4 ran out on Autumn 13. The alert said "The goat is starving: Pasture #4 feeds 0 of 9 grazers." Pastures #1–#3, which had regrown to 150, 237 and 262 grass, sat empty a few tiles away, and the line did not mention them. Then winter came. Between Autumn 23 and Winter 11, seven sheep and goats starved, one or two at a time. A bandit raid killed two more. The herd went from 11 tame grazers to 2 by Spring 1, Year 4 (`herd-winter-y2.webp` shows the snowed pasture the winter before).
- No hint ever named winter feeding. The farm's hint did ("Winter comes in 60 days… a cave within two levels freezes"). Nothing in the embark's Animals tab or the pasture panel says that grass stops in winter.

So a player who keeps a herd on the surface loses it every winter. The only warnings are "is starving" lines, the first already half-way to death (`ANIMAL_STARVE_DAYS` 10 at condition 100).

## What to do

- **A hint before winter**, beside the farm's: when a fortress has tame grazers on surface pastures only, about 20 days before winter. "Winter in 20 days: snow covers the grass and it stops growing. Grazers need a cave-moss pasture underground, or butcher some ([n] [S-s])."
- **An earlier line, per pasture:** when a pasture's grass will last fewer than about 7 days at its grazers' rate, one alert per pasture. "Pasture #4 will be bare in 5 days: 9 grazers, 40 grass. Pasture #2 has 237 grass: [n] [p]." Name the pasture with the most spare grass the herd can reach.
- **The starving line** names a pasture with spare grass when one exists, in place of or beside "feeds 0 of 9".
- **Keep the rule.** Animals still don't eat stored food. If the owner wants to decide that, it is a separate question.

## Spec

- `docs/02-systems/08-animals-and-domestication.md` § Pastures (winter feeding), § Player-facing (announcements).
- `docs/02-systems/24-ui-and-input.md` § Hints (the winter hint), § Announcements.
- `src/ui/strings.ts` (new strings), `src/content/strings.json`.

## Tests

- An announcement test: a pasture whose grass lasts under 7 days at its herd raises the line once, naming a second pasture with spare grass.
- A hint test: grazers on surface pastures only, 20 days before winter, give the hint once a year.

## Done

- "Winter in 20 days: snow covers the grass and none regrows until spring. Your 6 grazers need a cave-moss pasture underground, or butcher some ([n] [S-s])." A note on Autumn 9 each year the fortress keeps tame grazers and none of its pastures has grass under a roof. It is a log note, not a hint row, so it comes every year whatever the hints setting.
- "Pasture #4 will be bare in 5 days: 9 grazers, 40 grass. Pasture #2 has 237 grass: [n] [p]." A standing alert, once a day, while a pasture's grass lasts fewer than `PASTURE_BARE_WARN_DAYS` (7) at its grazers.
- The starving line names the pasture with the most grazers to spare, as the alert does.

## Probe

The food probe (`test/perf/t1336_food_probe.test.ts`, `three-years-p0-3`, temperate forest, a herd of two goats and two sheep on a pasture of 300 tiles) ran on Measure 50151287700 (base) and 50151302016 (this change). The script does not act on any line.

| | Base | This change |
|---|---|---|
| Herd at the end of Y1 Autumn / Y1 Winter / Y3 Winter | 6 / 2 / 2 | 6 / 0 / 0 |
| Starved deaths over the three years | 4 | 8 |
| Winter note; "will be bare" alert-days | none; none | 1 (Autumn 9); 32 |
| Seeds at the end (turnip, strawberry, dimcap, flax) | 208, 134, 56, 5 | 726, 200, 1056, 5 |
| Food at the end | 2629 | 2548 |
| "Will rot soon" alerts / surplus rot notes | 271 / 0 | 1 / 43 |
| Alerts / notes over three years | 1690 / 645 | 1502 / 769 |

Flax stays at 5 in both runs because the script never sows flax. The herd now gets its warning, but with nobody acting on it, the whole herd dies in its first winter. Whether a cave pasture saves it is in [T-1346-herd-winter-outcome](../../work/T-1346-herd-winter-outcome.md).
