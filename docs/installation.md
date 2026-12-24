# Installation

Vibe Code Mode Basic is two plain Markdown files. There is no package to install, no build step, and no dependency.

- Command: `.opencode/commands/vibe-code-mode.md`
- Skill: `.opencode/skills/vibe-code-mode/SKILL.md`

## Project vs global

| Layout | Command path | Skill path | When to use |
| --- | --- | --- | --- |
| Project (recommended) | `<project>/.opencode/commands/vibe-code-mode.md` | `<project>/.opencode/skills/vibe-code-mode/SKILL.md` | Commit with the project so everyone gets the same mode |
| Global (optional) | `~/.config/opencode/commands/vibe-code-mode.md` | `~/.config/opencode/skills/vibe-code-mode/SKILL.md` | Use across all your projects |

On Windows, `~/.config/opencode` is `C:\Users\<you>\.config\opencode`.

| Layout | Windows | macOS / Linux |
| --- | --- | --- |
| Project | `<project>\.opencode\commands\vibe-code-mode.md` and `<project>\.opencode\skills\vibe-code-mode\SKILL.md` | `<project>/.opencode/commands/vibe-code-mode.md` and `<project>/.opencode/skills/vibe-code-mode/SKILL.md` |
| Global | `C:\Users\<you>\.config\opencode\commands\vibe-code-mode.md` and `C:\Users\<you>\.config\opencode\skills\vibe-code-mode\SKILL.md` | `~/.config/opencode/commands/vibe-code-mode.md` and `~/.config/opencode/skills/vibe-code-mode/SKILL.md` |

Use either layout, or both. If the same file name exists in both, the project copy wins because project configuration is loaded for that project.

## Verify registration

1. Confirm both files exist at the chosen paths with the exact names above.
2. Start or restart OpenCode in the project.
3. Type `/vibe-code-mode` and confirm the command appears in the command list.
4. Run `/vibe-code-mode` with a request and confirm the skill `vibe-code-mode` is loaded before work starts.

If the command is missing or the skill is not found, see [troubleshooting.md](troubleshooting.md).

## Upgrade

Replace both files with the new versions from this repository. There is no state to migrate and no cache to clear; restart OpenCode if the old copy is still loaded.

If you installed both project and global copies, update every copy you use. A stale project copy overrides a fresh global copy.

## Uninstall

Delete both files from every location you installed them:

- `.opencode/commands/vibe-code-mode.md`
- `.opencode/skills/vibe-code-mode/SKILL.md`
- `~/.config/opencode/commands/vibe-code-mode.md` (if present)
- `~/.config/opencode/skills/vibe-code-mode/SKILL.md` (if present)

After that `/vibe-code-mode` is no longer registered and the skill does not invoke. No other cleanup is needed.

## Coexistence of project and global copies

You can keep a global copy for general use and a project copy for a project that wants a pinned version. The project copy wins for that project. To avoid surprise differences, keep both at the same version or remove the one you do not need.

## Checks

An optional static check is included for maintainers:

```text
node tests/check-basic.mjs
```

It verifies the two canonical files exist and meet the Basic rules. It does not test model behavior.
