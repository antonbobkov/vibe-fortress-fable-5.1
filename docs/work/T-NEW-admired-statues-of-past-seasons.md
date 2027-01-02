# T-NEW — The save keeps every season's admired statues

**Source:** the long-session audit (`reports/audits/2027-01-02-long-session.md`) · **Kind:** save size · **Severity:** low · **Size:** S · **Status:** open

10 notes which dwarf has admired which statue in which season (`statueSeen` in `src/systems/morale/index.ts`), so that each gives its thought once a season. Nothing takes a note of a past season out, and it is saved. One hall had 34 KB of them in its save's 4.75 MB (before packing) at the end of year 7, about 7 KB more each year; they are sorted whole at each save.

It was not mended with the audit, because the notes are part of the state the world hash covers.

## Proposal

When a season begins, drop the keys of the seasons before (and the spans of `admired_days` that are over). An old save drops its own at its next season.

## Done when

After nine years the list holds no key of a season before the present one, every thought comes as before (a test over two seasons), and the goldens that change are named.
