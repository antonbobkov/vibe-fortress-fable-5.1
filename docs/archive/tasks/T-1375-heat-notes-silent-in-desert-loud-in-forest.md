# T-1375 — Heat notes are back to front: the picker is silent in a 36°C desert summer, while the alert cries at a forest's 29°C noon

**Closed:** 2026-12-22, in 24f4a8f01.

**Source:** play-test 27 (`reports/audits/2026-12-19-playtest-27.md`, finding 6) · **Severity:** minor (it misleads both ways, but the farm panel note is right) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1359 added "Too hot to grow" to the farm panel and an alert once a season (`src/ui/farm-heat.ts`). It left the crop picker's `too hot` reason as it was. In play the two disagree.

- **Temperate forest** (seed `deep-327-1`, Elderfen; "summer 23°C"):
  - On Summer 1 the alert said "Farm plot #1: the heat has stopped the turnip (10 of 10 crops over 28°C)".
  - The farm tile's temperature ran 13–29°C in summer, so it was over turnip's 28°C only at midday.
  - The turnips ripened on time, about Summer 12.
  - The alert fires when any growing tile is over `maxC` at the hourly check, so a one-hour peak reads as a stopped crop.
- **Desert** (seed `deep-8980-1`, Crackmoor; "summer 36°C"):
  - In Spring I opened the Summer row of the crop picker. It offered "turnip · 16 days · food" and "flax · 20 days · cloth", with no word of heat.
  - The farm tile then ran 27–52°C through Summer.
  - `farmReason` (`src/ui/panels/zones.ts`) gives `too hot` only for the current season (`now`), and only when the plot's *minimum* is over the crop's `maxC`. So no future season is ever marked, and even this summer's 27°C nights clear turnip.

A player in the forest sees a false alarm. A player in the desert gets no warning at the only point where it would help: choosing the summer crop in spring.

## What to do

- Picker: for each season row, compare the crop's `maxC` with the site's mean temperature for that season (the world-map climate line, plus the plot's depth offset). Mark it `too hot` when the mean is above `maxC`. Mark it "hot: grows slowly" when the season's day peak is above `maxC` but the mean is not.
- Alert: fire only when the heat has held the crop back for a whole day, or when the day's mean is over `maxC`, not at one hourly peak.
- Keep the farm panel's live note as it is. It is accurate for the moment it describes.

## Spec

- `docs/02-systems/07-plants-and-farming.md` (§ Growth, `tempOk`; § Farm plots).
- `docs/04-implementation/ui-screens/panels.md` (farm plot panel, crop picker).

## Tests

- A UI test: in a site with summer 36°C, the Summer row of the picker marks turnip `too hot` while it is still Spring.
- A UI test: a temperate plot over `maxC` for one hour at noon raises no alert; over it for a full day raises one.

## Decision

- **The season's figures come from 06.** `weather.seasonDayTempsC(season?)` and `materials.seasonTempRangeAt(i, season?)` take an optional season (the current one by default), so the picker reads each row's own season through the same path the current row always used. This is the "world-map climate line plus the plot's depth offset": the clear-day range is `seasonBase + temperSpread ± 6`, and 05 adds the depth blend and the hearth. A two-line touch in `src/systems/weather` (owned this round by t-sim-whim-snow); no weather behaviour changes.
- **Mean and peak.** The day curve averages 0, so the season's mean on a tile is the middle of its clear-day range. `too hot` when the mean on the plot's *coolest* tile is over `maxC` (every tile stands still most of each day); "hot at noon" when the peak on its *warmest* tile is over `maxC` but that mean is not. The warning reads "hot at noon", not the work file's "hot: grows slowly": the longer words were cut off after a long crop name ("nettle (no seeds) hot:»") in the sidebar's list at 1920 × 1080. It is a warning, not a reason: the name stays bright, the days note stays, the detail is in red.
- **Too cold stays on the current row only.** The finding is about heat; widening the cold reason to every row would change rows players read today without a play-test asking for it.
- **The alert reads a whole day.** `HeatWatch` sums each growing crop's temperature hour by hour; at the turn of a day a crop read in all 24 hours whose mean was over `maxC` counts. A day held back all day is a day whose mean is over `maxC`, so the one test covers both of the work file's conditions. The line says so: "(19 of 19 crops over 30°C all day on average)". Not saved: after a load the first full day is read afresh.

## Progress

- 2026-12-22 (t-pt27-minor): done on the branch; CI run 51022719521 on the finished code (merged with master bbda176b3; 51018948579 before the merge), e2e 64 passed; world hashes unchanged, so no sweep. Screenshots in out/t-pt27-minor-shots/.
