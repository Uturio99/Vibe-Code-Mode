# Troubleshooting

## Skill not found

The command loads the skill by exact ID `vibe-code-mode`. If the skill file is missing or misnamed, the command reports the blocker and stops. It will not install the skill or try another path.

Check that this file exists with this exact name:

- Project: `.opencode/skills/vibe-code-mode/SKILL.md`
- Global: `~/.config/opencode/skills/vibe-code-mode/SKILL.md` (Windows: `C:\Users\<you>\.config\opencode\skills\vibe-code-mode\SKILL.md`)

Check that the folder is `vibe-code-mode` and the file is `SKILL.md`. Restart OpenCode after fixing.

## Command not visible

Check that the command file is named exactly `vibe-code-mode.md` and sits in a `commands` folder:

- Project: `.opencode/commands/vibe-code-mode.md`
- Global: `~/.config/opencode/commands/vibe-code-mode.md`

Common causes: the file was saved as `vibe-code-mode.md.txt`, it sits in the wrong folder (not `.opencode/commands/`), or OpenCode was not restarted. Type `/` and look for `vibe-code-mode` in the command list.

## Empty arguments

Running `/vibe-code-mode` with no request, or only spaces, is expected to stop. The agent asks what you want to do and does not continue earlier work. Send a new command with the request on the same line.

## Plan vs Build

The command does not switch agent, model, or permissions.

- In Plan mode, the agent plans and does not edit files. A request to fix code will produce a plan, not a change.
- In Build mode, the agent uses the permissions already granted.

Switch modes in your host when you want edits. If the agent refuses an edit in Plan mode, that is expected.

## No test available

If the project has no check to run, the agent should say so instead of claiming the work is Verified. Add a small check where it matters, or accept the change as **Accepted** with the limit stated plainly.

## Model ignores the rules

The skill is guidance, not a host-enforced control. Models can miss or ignore instructions, especially in long contexts or with weak models. If that happens, restate the constraint in your prompt, use a smaller request, or switch to a model that follows instructions more reliably. Your host permissions remain the real limit.

## Duplicate project and global copies

If you installed both a project copy and a global copy, the project copy wins for that project. A stale project copy can hide an upgraded global copy. Keep both at the same version, or delete the copy you do not use.

## Still stuck

Open an issue with your OpenCode version, install paths (project or global), the exact command you ran, and what happened. Do not paste secrets or tokens.
