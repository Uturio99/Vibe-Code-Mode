# Advanced

Advanced is the paid companion to Basic, available separately on Agensi. This page describes what it covers and its acknowledged limitations.

## Availability

- Not included in this repository. This repository contains Basic only.
- Available separately on Agensi for $4.99 as a one-time purchase: https://www.agensi.io/skills/vibe-code-mode-advanced
- Basic is free, complete, and usable on its own.

Advanced is complementary to Basic. It does not require 9router, Ponytail, or Superpowers.

## Philosophy

Hands-off between approval points; evidence at every handoff.

Basic keeps a single agent honest on a scoped request. Advanced is for less supervision on complex, multi-step work: do more of the coordination itself between the points where you approve, and hand back evidence rather than bare claims.

## Capabilities

- **Research-first decisions**: before writing new code, decide whether to reuse, adapt, or build new, and record the reason.
- **Risk classification**: classify work from L0 to L4 so heavier process is reserved for riskier changes.
- **Adaptive delegation**: use subagent tools when they exist and when delegation clearly helps; otherwise do the work directly.
- **Context budgets**: track and bound how much context is pulled in.
- **Independent verification**: verify work beyond the author's own report where possible.
- **Evidence handoff**: pass checks, limits, and open questions between steps and back to you.
- **Failure recovery**: detect a failed step and recover without silently widening scope.
- **Explicit stop signals**: `VCM_BLOCKED` when work cannot proceed honestly, `VCM_BUDGET_EXCEEDED` when a budget is reached.

## Requirements and limitations

- Depends on your own model and provider. Advanced is not a model, does not supply one, and includes no models or API credits.
- Adaptive delegation and independent verification use subagent tools when the host provides them; without those tools, work proceeds sequentially and anything that could not be independently checked is reported as unverified.
- Not a runtime or plugin. It does not enforce controls in the host; like Basic, it is guidance the agent follows.
- No lifetime support promise.
- Details may change. Nothing here is an invented spec or a commitment to a date.

## Where to get Advanced

Advanced is available on Agensi: https://www.agensi.io/skills/vibe-code-mode-advanced

Basic in this repository is free, complete, and usable on its own.
