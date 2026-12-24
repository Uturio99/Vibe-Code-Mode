# Advanced

Advanced is the paid companion to Basic. It is described here so you know what it is intended to be. Details below are plans, not finished product claims.

## Availability

- Not included in this repository. This repository contains Basic only.
- Prepared for separate distribution via Agensi.
- Not yet on sale. There is no purchase link yet, and none is posted here.
- Price when available: $4.99, via Agensi.

Advanced is complementary to Basic. It does not require 9router, Ponytail, or Superpowers.

## Philosophy

Hands-off between approval points; evidence at every handoff.

Basic keeps a single agent honest on a scoped request. Advanced is meant for less supervision on complex, multi-step work: do more of the coordination itself between the points where you approve, and hand back evidence rather than bare claims.

## Intended capabilities

- **Research-first decisions**: before writing new code, decide whether to reuse, adapt, or build new, and record the reason.
- **Risk classification**: classify work from L0 to L4 so heavier process is reserved for riskier changes.
- **Adaptive delegation**: use subagent tools when they exist and when delegation clearly helps; otherwise do the work directly.
- **Context budgets**: track and bound how much context is pulled in.
- **Independent verification**: verify work beyond the author's own report where possible.
- **Evidence handoff**: pass checks, limits, and open questions between steps and back to you.
- **Failure recovery**: detect a failed step and recover without silently widening scope.
- **Explicit stop signals**: `VCM_BLOCKED` when work cannot proceed honestly, `VCM_BUDGET_EXCEEDED` when a budget is reached.

## Requirements and limitations

- Depends on your own model and provider. Advanced is not a model and does not supply one.
- Not a runtime or plugin. It does not enforce controls in the host; like Basic, it is guidance the agent follows.
- No lifetime support promise.
- Details may change before release. Nothing here is an invented spec or a commitment to a date.

## If you want to follow along

Watch for a verified Agensi listing announcement from Branché Studio. Until then, Basic in this repository is complete and usable on its own.
