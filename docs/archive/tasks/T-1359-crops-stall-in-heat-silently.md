# T-1359 — A desert summer stops the barley and the farm says nothing

**Closed:** 2026-12-18, in fc6b4a65c.

**Source:** play-test 26 (`reports/audits/2026-12-18-playtest-26.md`, finding 4) · **Size:** S · **Needs:** — · **Status:** done

## Why

In the desert fortress (seed `deep-8980-1`, Crackmoor at 29,7) I zoned a 19-tile farm on the sand by the wagon in Spring, Year 1 and picked barley (`crop-picker.webp`). The crop picker said "barley · 28 days · food, drink"; it marks hops and pumpkin "not in spring", but says nothing of heat. The site summary gave the climate as "summer 36°C".

- Spring 14: sown.
- Summer: 32 to 41°C, with a heatwave. No barley ripened through Summer and Autumn. No line, no note on the farm's panel, no alert.
- Winter 1: "Frost killed 10 plants of barley." That was the first word about the crop.

07 § Growth: a plant grows only while `minC ≤ T ≤ maxC`. Barley's `maxC` is 30, so a desert summer stops it outright for a season. The farm panel has a note for cold ("Too cold to grow: 4 of 24 tiles are under 2°C for dimcap.", panels.md § Zones) but none for heat. A new player in the desert sows barley in Spring and can't tell why nothing comes up.

## What to do

- In the farm panel, mark a crop that is stalled by heat ("Too hot to grow: 19 of 19 tiles are over 30°C for barley."), as the cold note does.
- In the crop picker, add the same note when the site's season temperature is above the crop's `maxC` this season or the next.
- Maybe one alert the first time a farm stalls for heat, with the season it will grow in.

## Spec

- `docs/02-systems/07-plants-and-farming.md` § Growth (`tempOk`) and § Farm plots (the panel's notes).
- `docs/04-implementation/ui-screens/panels.md` (farm plot panel, crop picker).

## Tests

- A UI test: a farm of barley at 38°C shows "Too hot", and the picker notes it.

## Progress

- Done. The farm plot panel adds "Too hot to grow: {n} of {m} tiles are over {max}°C for {name}." with "It grows again when the heat breaks; …" under the cold note. A plot whose growing crops the heat stops is an alert once a season (`announce.crop_heat`, checked hourly by `src/ui/farm-heat.ts`). The crop picker's existing `too hot` reason stays as it was.
- Test: `test/unit/ui/t1359-too-hot.test.ts` (the panel note at 38°C; the alert told once, naming the plot, the crop and 30°C).
