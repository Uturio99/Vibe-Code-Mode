![Vibe Code Mode banner](assets/hero.png)

# Vibe Code Mode

**by Branché Studio**

![OpenCode](https://img.shields.io/badge/OpenCode-skill-1A7A58?style=flat-square)
[![MIT](https://img.shields.io/badge/license-MIT-12211B?style=flat-square)](LICENSE)
![Zero Dependencies](https://img.shields.io/badge/dependencies-zero-525E57?style=flat-square)

[Quick Start](#quick-start) · [Workflow](#how-it-works) · [Examples](#see-it-in-action) · [Editions](#choose-your-edition) · [FAQ](#faq)

## Introduction

> **Less babysitting. More building.**
>
> Vibe Code Mode is a lightweight OpenCode skill that helps your coding agent stay focused, make smaller changes, and show evidence before calling the work done.
>
> No extra dependencies. No permanent configuration changes. You're still in control.

## Why Vibe Code Mode?

AI coding agents drift. A one-line bug fix turns into a refactor, a refactor turns into new configuration, and "done" arrives without a check. Vibe Code Mode keeps the work boring and honest:

- Keeps changes scoped to the request. Nearby issues get named, not silently fixed.
- Prefers the smallest targeted fix. For bugs, it inspects current behavior before rewriting.
- Makes the agent verify. It runs the relevant check after the last edit and reports what passed.
- Separates evidence from approval. **Verified** is a check result; **Accepted** is your decision.
- Discloses limits plainly. The agent claims no more than the evidence shows.

## Quick Start

Copy two plain Markdown files into your project:

| Purpose | Project path |
| --- | --- |
| Slash command | `.opencode/commands/vibe-code-mode.md` |
| Skill | `.opencode/skills/vibe-code-mode/SKILL.md` |

Or install them globally under `~/.config/opencode/` (on Windows, `C:\Users\<you>\.config\opencode`). See [docs/installation.md](docs/installation.md) for both layouts, upgrade, and uninstall.

Then run the command with your request:

```text
/vibe-code-mode Fix the Save button on the Profile page
```

There is no build step and no dependency. The skill and command are explicit-invocation only: the skill does not auto-invoke, and the command applies only to the request you pass to it.

## How It Works

Vibe Code Mode is guidance, not a runtime. It applies only while invoked and sets no permanent state.

![Vibe Code Mode workflow: four connected steps — 01 Scope (define what matters), 02 Inspect (understand the existing code), 03 Change (keep edits focused), 04 Verify (show the evidence).](assets/workflow.svg)

1. **Scope** — define what matters. Settle `v1 / Later / Non-goals` for new work, keep `v1` to the smallest complete change, and name what is deferred.
2. **Inspect** — understand the existing code. Read narrowly, and for bugs check what still works and the rollback path before any risky edit.
3. **Change** — keep edits focused. Prefer a minimal targeted fix, make small in-scope changes when the mode and permissions allow, and do not widen scope for nearby issues.
4. **Verify** — show the evidence. Run the relevant check after the last edit and report what changed, what was run, and the result. If no check exists, say so.

The skill works within your current mode and permissions: Plan mode plans without editing files, and Build mode uses the permissions you already have. It delegates only when that clearly helps, asks before actions with consequences or costs, and replies in your language.

## See It in Action

![Without vs with Vibe Code Mode: two approaches to one request. Illustrative example; results vary by model.](assets/before-after.svg)

| Without VCM | With VCM |
| --- | --- |
| Rewrites unrelated code | Keeps the fix scoped |
| Adds unnecessary dependencies | Reuses existing solutions |
| Says "Done" | Reports what was checked |
| Hides uncertainty | States what remains unverified |

The comparison is an illustrative example; results vary by model.

Using the Quick Start request on the Profile page, here is what good Basic behavior looks like (illustrative; responses vary by model):

- The agent reads the Profile page and the Save handler before editing.
- It identifies what still works and the rollback path.
- It makes one small, targeted change.
- It runs the relevant check, then reports what changed, what was run, and the result.
- If no check exists, it says so instead of claiming the fix is Verified.
- If the issue needs a larger change, it names what is in scope and what is deferred.

See [docs/examples.md](docs/examples.md) for more scenarios, including Plan mode and a request in Vietnamese.

## Verified vs Accepted

![Vibe Code Mode verification pipeline: Implemented (code changed, Agent) connects via a solid rail to Verified (checks passed, Agent), which connects via a dashed rail to Accepted (your decision, Human). Heading: "Verified is not Accepted."](assets/verification.svg)

- **Implemented** — the code was changed.
- **Verified** — a check was run on the current code and it passed. The agent names the check and the result.
- **Accepted** — your decision to take the result. Passing checks do not decide product tradeoffs for you.

If no check was run, or no check exists, the work is not called Verified. The agent states what remains unverified instead.

## Choose Your Edition

Basic is free, complete, and usable on its own. It is included in this repository.

Advanced is available separately on Agensi for $4.99 as a one-time purchase. It is **not included** in this repository. Advanced depends on your own model and provider and includes no models or API credits. It does not require 9router, Ponytail, or Superpowers, and there is no lifetime support promise.

| Capability | Basic | Advanced |
| --- | :---: | :---: |
| Scoped execution | ✓ | ✓ |
| Minimal targeted fixes | ✓ | ✓ |
| Evidence-based verification | ✓ | ✓ |
| Permission awareness | ✓ | ✓ |
| Research-first decisions | — | ✓ |
| Risk classification | — | ✓ |
| Adaptive delegation | — | ✓ |
| Context budgets | — | ✓ |
| Independent verification | — | ✓ |
| Failure recovery | — | ✓ |
| Structured handoff | — | ✓ |
| **Price** | **Free** | **$4.99 once** |

Adaptive delegation and independent verification use subagent tools when the host provides them; without those tools, work proceeds sequentially and anything that could not be independently checked is reported as unverified.

[Get Vibe Code Mode Advanced on Agensi — $4.99](https://www.agensi.io/skills/vibe-code-mode-advanced)

Read [docs/advanced.md](docs/advanced.md) for Advanced capabilities and acknowledged limitations.

## FAQ

<details>
<summary>Does it change my model or permissions?</summary>

No. The command loads the skill for the current request. It does not switch agent, model, or permissions.

</details>

<details>
<summary>Does it run by itself?</summary>

No. Auto-invoke is off (`opencode/autoinvoke: false`). You invoke `/vibe-code-mode` explicitly.

</details>

<details>
<summary>What does "Verified" mean here?</summary>

A check was run on the current code and it passed. That does not mean you approved the change; approval is **Accepted**.

</details>

<details>
<summary>Does it send data anywhere?</summary>

No telemetry is included, and the skill and command require no network. The skill also instructs the agent never to expose secrets or circumvent permissions. These instructions are guidance for the agent, not host-enforced controls; your host and permissions remain the source of truth.

</details>

<details>
<summary>Is Advanced included?</summary>

No. This repository contains Basic only. Advanced is available separately on Agensi for $4.99 as a one-time purchase. Basic is free, complete, and usable on its own.

</details>

## Documentation

- [Installation](docs/installation.md)
- [Examples](docs/examples.md)
- [Advanced](docs/advanced.md)
- [Troubleshooting](docs/troubleshooting.md)
- [Changelog](CHANGELOG.md)
- [License](LICENSE)
- [Issues](https://github.com/Uturio99/DSH-Vibe-Code-Mode/issues)

---

<p align="center">
  <img src="assets/brand-mark.svg" alt="Branché Studio brand mark" width="32" /><br />
  A product by <strong>Branché Studio</strong>
</p>
