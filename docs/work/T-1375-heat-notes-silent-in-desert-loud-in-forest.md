# T-1375 — Heat notes are back to front: the picker is silent in a 36°C desert summer, while the alert cries at a forest's 29°C noon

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
