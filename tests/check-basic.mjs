// Static checks for Vibe Code Mode Basic. Node.js standard library only.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const skillPath = join(root, '.opencode', 'skills', 'vibe-code-mode', 'SKILL.md');
const commandPath = join(root, '.opencode', 'commands', 'vibe-code-mode.md');

const checks = [];
const check = (name, fn) => {
  try {
    const ok = fn();
    if (!ok) throw new Error('assertion returned false');
    checks.push({ name, ok: true });
  } catch (err) {
    checks.push({ name, ok: false, error: err.message });
  }
};

check('canonical skill file exists', () => {
  if (!existsSync(skillPath)) throw new Error(`missing ${skillPath}`);
  return statSync(skillPath).isFile();
});

check('canonical command file exists', () => {
  if (!existsSync(commandPath)) throw new Error(`missing ${commandPath}`);
  return statSync(commandPath).isFile();
});

const skill = existsSync(skillPath) ? readFileSync(skillPath, 'utf8') : '';
const command = existsSync(commandPath) ? readFileSync(commandPath, 'utf8') : '';

check('SKILL.md starts with YAML frontmatter', () => {
  return skill.startsWith('---\n') || skill.startsWith('---\r\n');
});

const frontmatterMatch = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(skill);
const frontmatter = frontmatterMatch ? frontmatterMatch[1] : '';

check('frontmatter name is vibe-code-mode', () => {
  return /^name:\s*vibe-code-mode\s*$/m.test(frontmatter);
});

check('description mentions when to use', () => {
  const m = /^description:\s*(.+)$/m.exec(frontmatter);
  if (!m) throw new Error('description missing');
  return /\buse when\b/i.test(m[1]);
});

check('metadata autoinvoke is false', () => {
  return /opencode\/autoinvoke:\s*false\s*$/m.test(frontmatter);
});

check('skill states Verified vs Accepted distinction', () => {
  return /\*\*Verified\*\*/.test(skill) && /\*\*Accepted\*\*/.test(skill);
});

check('skill states explicit-invocation rule', () => {
  return /only while this skill is invoked/i.test(skill);
});

check('command references skill id vibe-code-mode', () => {
  return command.includes('vibe-code-mode') && command.includes('`vibe-code-mode`');
});

check('no network imports or external dependencies in check script', () => {
  const self = readFileSync(fileURLToPath(import.meta.url), 'utf8');
  const specs = [...self.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
  return specs.length > 0 && specs.every((s) => s.startsWith('node:'));
});

check('no file outside allowed paths is required', () => {
  // This script reads only the two canonical files and itself; existence of any other repo file is not required.
  return existsSync(skillPath) && existsSync(commandPath) && existsSync(fileURLToPath(import.meta.url));
});

check('skill byte size <= 3072', () => {
  const bytes = Buffer.byteLength(skill, 'utf8');
  if (bytes > 3072) throw new Error(`${bytes} bytes`);
  return true;
});

check('command byte size <= 2048', () => {
  const bytes = Buffer.byteLength(command, 'utf8');
  if (bytes > 2048) throw new Error(`${bytes} bytes`);
  return true;
});

let failed = 0;
for (const c of checks) {
  if (c.ok) {
    console.log(`PASS ${c.name}`);
  } else {
    failed++;
    console.log(`FAIL ${c.name}: ${c.error}`);
  }
}

console.log(failed === 0 ? `All ${checks.length} checks passed.` : `${failed} of ${checks.length} checks failed.`);
process.exit(failed === 0 ? 0 : 1);
