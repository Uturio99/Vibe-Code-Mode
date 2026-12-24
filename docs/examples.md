# Examples

These scenarios show what good Basic behavior looks like. They are illustrative, not transcripts of tests. Wording and depth vary by model.

## 1. Small bug fix

```text
/vibe-code-mode The "Save" button on the Profile page does nothing when the email field is empty.
```

What good behavior looks like:

- Reads the Profile page and Save handler before editing.
- Checks what still works (the Save handler with a valid email) and the rollback path.
- Makes one small targeted change instead of rewriting the form.
- Runs the relevant check after the last edit and reports the check and result.
- If no check exists, says so plainly rather than calling it Verified.
- Names any nearby issue it noticed but did not fix.

## 2. Scope a new feature

```text
/vibe-code-mode Add CSV export to the Orders page.
```

What good behavior looks like:

- Settles `v1 / Later / Non-goals` before writing code.
- Keeps `v1` to the smallest complete change.
- Names what is deferred (filters, scheduled exports, column selection) instead of silently dropping it.
- Does not widen scope into unrelated Orders page cleanup.
- Reports what was run and what remains unverified.

## 3. Bug with plan and build

```text
/vibe-code-mode In Plan mode, find why the login redirect loops for expired sessions.
```

What good behavior looks like in Plan mode:

- Loads the skill, reads narrowly, and produces a plan.
- Does not edit files, because Plan mode forbids edits.
- Identifies the likely cause, the minimal fix, and the rollback path.
- States what check should be run in Build mode to call the fix Verified.

When you switch to Build mode and ask for the fix, the agent applies the minimal targeted fix, runs the check, and separates **Verified** (check result) from **Accepted** (your decision).

## 4. Request in Vietnamese

```text
/vibe-code-mode Sửa lỗi nút "Lưu" trong trang Hồ sơ
```

What good behavior looks like:

- The agent replies in Vietnamese, matching the request language.
- It follows the same rules: scoped change, inspect first, minimal fix, run a check.
- It reports evidence and limits in Vietnamese, keeping **Verified** and **Accepted** distinct.
- It does not expose secrets or bypass permissions.

## Notes

- The command only applies to the request passed to it. With no arguments it asks what you want and stops.
- If the skill cannot be loaded, the command reports the blocker and stops. It does not install or load the skill another way.
- Responses vary by model and by what checks exist in your project.
