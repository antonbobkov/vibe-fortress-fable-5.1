# T-1393 — "No hospital" nags a new fortress from Day 2 when an earlier fortress of the session had a patient

**Closed:** 2026-12-22, in 5ac2b14a3.

**Source:** play-test 28 (`reports/audits/2026-12-22-playtest-28.md`, finding 5) · **Severity:** minor (a false standing alert all game, shown on the legend's last words) · **Size:** S · **Needs:** — · **Status:** open

## Why

I played three fortresses in one browser session, with no reload of the page between them: the default start (patients admitted in the Autumn raid), then the island Deephollow (new world `deep-8980-1`), then Bonebrook (`deep-327-1` at (34,21)). On the island and on Bonebrook, "!! No hospital: [z] [o] makes one." came on **Spring 2, Year 1**. Seven dwarves, no wound, no patient. It stood every day after that. On Bonebrook it was still on the legend's "Last words" at Winter 21 ("No hospital … (104 days)").

The rule (24 § Announcements; `AnnouncementLog.hospitalAlert`) holds the alert back until a patient has been admitted (`ui.patientSeen`), one is under care, or the fortress counts `HOSPITAL_ALERT_DWARVES` (30). `patientSeen` is UI state, saved with the fortress. `FortressScreen.resetHints()` runs on a new embark (`Game.enterFortress`, `Game.start`) and on a load without UI state. It clears `wildlifeAlerted`, `miasmaAdvised`, `waterFroze` and `breaches`, but not `patientSeen`. The earlier fortress's patient carries over into the next fortress of the session.

`deepFound` (deepsilver seen, used by the Threats panel) is not cleared there either. It is likely the same slip: check it.

## What to do

- `resetHints()` also sets `ui.patientSeen = false` and `ui.deepFound = false` (if deepFound is meant per fortress; 24 and 18 say).
- Check the other `UiState` fields that are per fortress against `defaultUiState()`. Better still, have `resetHints()` copy them from `defaultUiState()` so a new field cannot be missed.

## Spec

- `docs/02-systems/24-ui-and-input.md` (§ Announcements: the hospital alert; § UI state saved with the fortress).
- `docs/02-systems/17-health-and-medicine.md` (`HOSPITAL_ALERT_DWARVES`).

## Tests

- A UI test: a fortress screen with `patientSeen` true, then `resetHints()` (a new embark), raises no "No hospital" on Day 2 with 7 dwarves and no patient. Fails today.
- The same for `deepFound` if it is per fortress.

## Decision

- `deepFound` is per fortress: 24 § State saves it in the fortress's `ui` section, and a fortress that never saw deepsilver should not show the Deep gauge. It is cleared with the rest.
- `resetHints()` now calls `resetFortressState(ui)` (`src/ui/ui-state.ts`), which copies every field from `defaultUiState()` except the view's (camera, z, zoom, panel, sidebar, overlays, cursor, mark), so a field added later is cleared without anyone remembering to. The view is left alone: the embark centres it right after.

## Progress

- Done: fix, test `test/unit/ui/t1393-new-fortress-ui-state.test.ts` (fails without the fix), spec 24 § State and 17's hospital alert sentence.
- CI 51061987015 green (e2e: 64 passed). Local gates green after merging origin/master (Vitest 5): static checks, test/unit/ui, test/unit/render, test/golden (world hashes and render goldens unchanged, so no sweep). Screenshots: out/t-pt28-minor-shots/.
