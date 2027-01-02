# T-1964 — Panels that explain themselves with keys only

**Source:** [play-test 77](../../reports/audits/2027-01-02-playtest-77.md) · **Kind:** text · **Severity:** low · **Size:** S · **Needs:** nothing; picked as proposed (2027-01-01) · **Status:** open

These lines tell the player which key to press and not that a click does the same. All of these things can be clicked:

| Where | The line |
|---|---|
| Build | "↑↓ choose, Enter picks…", "Enter places." |
| Zones | "Tab next · Enter open · / filter" |
| Farm plot | "↑↓ season · Enter choose crop" |
| Trade | "[Tab] side" |
| A lever's link | "Enter here. Esc cancels." |
| Military, no weapon | "([Esc] then [o])", which closes the panel first; the button row opens Orders at once |

**Proposed:** where a click does it too, say the click first or leave the line out: "Click a zone to open it." Not touched: `hint_paused` and `speed_tip_paused`, which are on the owner's page already.

**Done when:** the owner has seen the texts and they stand.
