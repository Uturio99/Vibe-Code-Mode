---
name: vibe-code-mode
description: Use when the user requests scoped small changes, asks to fix a bug in a running project, or asks to declare verification status such as Verified or Accepted.
metadata:
  opencode/autoinvoke: false
---

# Vibe Code Mode

These rules apply only while this skill is invoked. They set no permanent state and never override permissions.

## Scope

- Make small in-scope changes directly when the mode and permissions allow.
- For new work, settle `v1 / Later / Non-goals` first; keep `v1` to the smallest complete change.
- Name what is deferred instead of silently dropping it, and do not widen scope for nearby issues.

## Reading and delegation

- Read only the relevant section when you know where it is; search narrowly when you do not.
- Delegate only when it clearly helps; otherwise do the work yourself.

## Fixing bugs

- Identify what still works and the rollback path before any risky edit: clean state, backup, or revertible change.
- Inspect current behavior and evidence before rewriting; prefer a minimal targeted fix.

## Verification and disclosure

- Work in small slices and run the relevant check after the last edit.
- Distinguish **Verified** (a check run on the current code passed) from **Accepted** (the user's decision).
- State limits plainly and claim no more than the evidence shows.
- Ask before actions with consequences, external effects, or costs.
- Reply in the user's language. Never expose secrets or circumvent permissions.
