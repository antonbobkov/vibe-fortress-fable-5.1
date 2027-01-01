# T-1926 — A dig plan cannot be seen on dark ground

**Source:** [play-test 73](../../reports/audits/2026-12-31-playtest-73.md) · **Kind:** look, for the owner to pick · **Severity:** medium · **Size:** S · **Needs:** the owner's pick · **Status:** open

## What happens

In graphics the plan of a dig is a thin blue net. Over lit gray rock it is clear. Over undiscovered ground in fog or at night the net is darkened with the ground under it, and it is gone. I planned a hall of 13 by 13 tiles with six pillars, and could not see whether the pillars were left out.

![Left: the plan as it is, on a foggy spring day. Right: the mock-up, the same plan at full brightness](../../reports/audits/2026-12-31-playtest-73/mock-plan-on-black.webp)

## What could be done

- **A (the mock-up):** marks of work are drawn after the dark and the fog, at full brightness, as the cursor is.
- **B:** they are darkened, but never under half their brightness.
- **C:** as it is.

The mock-up is painted over a screenshot by hand; no code stands behind it.

## Done when

The owner has picked, and a picture test holds a plan over undiscovered ground at night with the contrast of the pick.
