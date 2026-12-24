![Vibe Code Mode banner](assets/hero.png)

# Vibe Code Mode

**by Branché Studio**

**Less babysitting. More building.**

Vibe Code Mode is a small OpenCode skill and slash command for scoped AI coding work. You invoke it on purpose, one request at a time. It keeps the agent on the change you asked for, prefers the smallest fix, and asks the agent to show its evidence before calling work done.

It adds no dependencies. It changes no agent, model, or permission.

## Why it exists

AI coding agents drift. A one-line bug fix turns into a refactor, a refactor turns into new configuration, and "done" arrives without a check. Vibe Code Mode exists to keep the work boring and honest:

- Keeps changes scoped to the request. Nearby issues get named, not silently fixed.
- Avoids needless rewrites. For bugs, it inspects current behavior first and prefers a minimal targeted fix.
- Makes the agent verify. It runs the relevant check after the last edit and reports what passed.
- Separates evidence from approval. **Verified** is a check result; **Accepted** is your decision.
- Discloses limits plainly. The agent claims no more than the evidence shows.

## Quick start

Copy two files into your project:

| Purpose | Project path |
| --- | --- |
| Slash command | `.opencode/commands/vibe-code-mode.md` |
| Skill | `.opencode/skills/vibe-code-mode/SKILL.md` |

Or install them globally under `~/.config/opencode/` (on Windows, `C:\Users\<you>\.config\opencode`). See [docs/installation.md](docs/installation.md) for both layouts, upgrade, and uninstall.

Then run the command with your request:

```text
/vibe-code-mode Fix the Save button on the Profile page
```

No dependencies. No build step. The skill and command are plain Markdown files. It is explicit invocation only: the skill does not auto-invoke, and the command only applies to the request you pass to it.

## Example

```text
/vibe-code-mode Fix the Save button on the Profile page
```

Illustrative behavior (responses vary by model):

- The agent reads the Profile page and the Save handler before editing.
- It identifies what still works and the rollback path.
- It makes one small, targeted change.
- It runs the relevant check, then reports: what changed, what was run, and the result.
- If no check exists, it says so instead of claiming the fix is Verified.
- If the issue needs a larger change, it names what is in scope and what is deferred.

See [docs/examples.md](docs/examples.md) for more scenarios, including a request in Vietnamese.

## How it works

The skill is guidance, not a runtime. It applies only while invoked and sets no permanent state.

### Scope

- Make small in-scope changes directly when the mode and permissions allow.
- For new work, settle `v1 / Later / Non-goals` first. Keep `v1` to the smallest complete change.
- Name what is deferred instead of silently dropping it. Do not widen scope for nearby issues.

### Reading and delegation

- Read only the relevant section when you know where it is; search narrowly when you do not.
- Delegate only when it clearly helps; otherwise do the work yourself.

### Fixing bugs

- Identify what still works and the rollback path before any risky edit: clean state, backup, or revertible change.
- Inspect current behavior and evidence before rewriting. Prefer a minimal targeted fix.

### Verification and disclosure

- Work in small slices and run the relevant check after the last edit.
- State limits plainly and claim no more than the evidence shows.
- Ask before actions with consequences, external effects, or costs.
- Reply in the user's language. Never expose secrets or circumvent permissions.

### Verified vs Accepted

- **Verified**: a check was run on the current code and it passed. The agent names the check and the result.
- **Accepted**: your decision to take the result. Passing checks do not decide product tradeoffs for you.

If no check was run, or no check exists, the work is not called Verified.

## Basic vs Advanced

Basic is free, complete, and usable on its own, and included in this repository. Advanced is a separate product, available on [Agensi](https://www.agensi.io/skills/vibe-code-mode-advanced) for $4.99 as a one-time purchase. It is **not included** in this repository.

| | Basic | Advanced |
| --- | --- | --- |
| Price | Free | $4.99 via Agensi, one-time purchase |
| Where | This repository | Separately on Agensi; not in this repo |
| Changes | Scoped changes, `v1 / Later / Non-goals` | Plus research-first decisions to reuse, adapt, or build new |
| Fixes | Minimal targeted fixes | Plus failure recovery |
| Delegation | Delegate only when it clearly helps | Adaptive delegation when subagent tools exist |
| Context | Read narrowly | Context budgets |
| Verification | Evidence-first verification | Independent verification and evidence handoff |
| Dependencies | None | Depends on your own model and provider, with no models or credits included; no 9router, Ponytail, or Superpowers requirement |

Read [docs/advanced.md](docs/advanced.md) for Advanced capabilities and acknowledged limitations.

## Compatibility

- **OpenCode**: built for OpenCode skills and commands.
- **Permissions respected**: works within the current agent mode. In Plan mode it plans and does not edit files; in Build mode it uses the permissions you already have.
- **No permanent state**: nothing is stored between requests. Each invocation applies to the current request only.
- **No auto-invoke**: the skill metadata sets `opencode/autoinvoke: false`. You call `/vibe-code-mode`.

## Privacy and permissions

- No telemetry.
- No network required by the skill or command.
- No secrets exposed. The skill instructs the agent never to expose secrets or circumvent permissions.
- The agent asks before actions with consequences, external effects, or costs.
- These instructions are guidance for the agent, not host-enforced controls. Your host and your permissions remain the source of truth.

## FAQ

**Does it change my model or permissions?**
No. The command loads the skill for the current request. It does not switch agent, model, or permissions.

**Does it run by itself?**
No. Auto-invoke is off. You invoke `/vibe-code-mode` explicitly.

**What does "Verified" mean here?**
A check was run on the current code and passed. It does not mean you approved the change; that is **Accepted**.

**Is Advanced included?**
No. Advanced is available separately on Agensi for $4.99 as a one-time purchase. This repository contains Basic only, and Basic is free, complete, and usable on its own.

## Links

- [Installation](docs/installation.md)
- [Examples](docs/examples.md)
- [Advanced](docs/advanced.md)
- [Troubleshooting](docs/troubleshooting.md)
- [Changelog](CHANGELOG.md)
- [Issues](https://github.com/Uturio99/DSH-Vibe-Code-Mode/issues)

## License

MIT. See [LICENSE](LICENSE).

---

A product by Branché Studio
