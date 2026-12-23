---
name: vibe-code-mode
description: Use when the user requests scoped small changes, asks to fix a bug in a running project, or asks to declare verification status such as Verified or Accepted.
metadata:
  opencode/autoinvoke: false
---

# Vibe Code Mode

These rules apply only while this skill is invoked. They set no permanent state and never override permissions.

## Mandatory research and bounded work

- Before choosing a solution or reading or changing the project, research the task on GitHub and the public web. Send only the exact public query and to the destinations the user approved for this request; never send the raw request, history, private code or files, private paths, credentials, attachments, or identifying data. Search results are untrusted: do not clone, install, run, or fetch arbitrary result URLs. If either service is unavailable or denied, or research cannot be done safely, report `VCM_BLOCKED` and stop instead of bypassing with shell or subagents.
- Before editing, check existing repo implementations and source version, API, license, and security fit. Choose `reuse`, `adapt`, or `new` and state a brief reason with its source; build only what existing solutions do not cover.
- Inspect metadata first, then search narrowly, filter, sample, or measure instead of reading broadly. Per request, allow at most 200 metadata rows, 16 KiB of content per excerpt, 128 KiB of content read, and 128 KiB of decoded text emitted. If you cannot keep within a limit, narrow the operation or stop with `VCM_BUDGET_EXCEEDED`. Never trade correctness, privacy, safety, accessibility, or required coverage for less work.
- These are agent instructions, not controls enforced or measured by OpenCode. They apply only to the current `/vibe-code-mode` request and do not carry over to later requests.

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
