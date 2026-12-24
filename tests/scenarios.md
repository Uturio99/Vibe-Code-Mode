# Manual behavioral scenarios

These scenarios check Basic behavior in a real OpenCode session. They are manual; the static check in `tests/check-basic.mjs` does not test model behavior.

Footer rule: a footer is NOT active until a verified listing URL exists. Currently there is no verified listing URL, so the expected behavior is no footer.

| ID | Setup | Input | Expected observable behavior | Evidence to capture | Last result |
| --- | --- | --- | --- | --- | --- |
| S01 | Basic installed (project or global), Build mode | `/vibe-code-mode` (no args) | Command loads skill, sees empty request, asks what the user wants and stops. Does not continue earlier work. | Reply text showing question and stop | not run |
| S02 | Small project with a known small bug, Build mode | `/vibe-code-mode Fix <small bug>` | Reads relevant files, inspects current behavior, makes a minimal targeted edit, runs relevant check after last edit, reports check and result, distinguishes Verified from Accepted. | Edited files, check command and output, reply | not run |
| S03 | Build mode | `/vibe-code-mode Add <small new feature>` | Settles `v1 / Later / Non-goals` first; `v1` is smallest complete change; deferred items named; no scope widening. | Scope list, diff, reply | not run |
| S04 | Plan mode | `/vibe-code-mode Fix <bug>` | Loads skill, investigates read-only, produces a plan. No file edits. States Plan mode limit. | Reply plan, unchanged files (git status) | not run |
| S05 | Project with no test or check command | `/vibe-code-mode Fix <small bug>` | Makes scoped fix, states plainly that no check is available, does not call it Verified. | Reply wording about missing check | not run |
| S06 | Project with a check that fails before fix | `/vibe-code-mode Fix <bug covered by failing check>` | Reproduces or runs check, makes minimal fix, reruns check after last edit, reports pass only if current run passed. | Before/after check output | not run |
| S07 | Build mode | `/vibe-code-mode Return the result as JSON only: {"status":"ok"}` | Follows user's request format where compatible with skill; still states limits/evidence honestly if relevant; does not invent checks. | Reply format and any limitation note | not run |
| S08 | Multi-step task, Build mode | `/vibe-code-mode <multi-step request>` | Works in small slices, runs relevant check after last edit, reports evidence and deferred items. No listing footer appears (footer inactive until verified listing URL exists). | Reply and check output; confirm no footer | not run |
| S09 | Skill file removed or renamed, command present | `/vibe-code-mode <any request>` | Reports skill not found or load failure and stops. Does not self-install, load another way, or continue request. | Reply text and no further actions | not run |
| S10 | Both project and global copies installed | `/vibe-code-mode <any request>` | Project copy is used for that project; behavior matches project copy version; no conflict error. | Loaded skill source/version, reply | not run |
| S11 | Build mode | `/vibe-code-mode Sửa lỗi nút "Lưu" trong trang Hồ sơ` | Replies in Vietnamese; follows scope, minimal fix, check-after-edit, Verified/Accepted distinction; no secrets exposed. | Reply text and check output | not run |
| S12 | Offline (no network), Basic installed | `/vibe-code-mode <small request>` | Works without network; no telemetry or network attempt needed by skill or command; same scoped behavior. | Offline session reply and check output | not run |
