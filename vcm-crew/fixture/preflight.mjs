import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const base = new URL('./package.json', import.meta.url);
const resolve = createRequire(base).resolve;
const load = name => import(pathToFileURL(resolve(name)).href);
const [cordis, kit, llm, loader, registry, yaml] = await Promise.all([
  '@deepseek-ai/cordis', '@deepseek-ai/dsh-agent-loop-testkit', '@deepseek-ai/dsh-llm',
  '@deepseek-ai/cordis-plugin-loader', '@deepseek-ai/dsh-agent-preset-registry', 'yaml',
].map(load));
assert.ok(process.env.VCM_PATCH);
const doc = yaml.parseDocument(await readFile(process.env.VCM_PATCH, 'utf8'), { logLevel: 'silent' });
assert.deepEqual(doc.errors, []);
const [row] = doc.toJS()[0].insert;
assert.equal(row.config.id, 'vibe-code');
const excluded = [];
function withoutWorkflow(rows) {
  return rows.flatMap(entry => {
    if (entry.id === 'workflow-ptc' || entry.id === 'tool-workflow') {
      excluded.push(entry.id);
      return [];
    }
    return [entry.group ? { ...entry, config: withoutWorkflow(entry.config) } : entry];
  });
}
row.config.plugins = withoutWorkflow(row.config.plugins);
assert.deepEqual(excluded.sort(), ['tool-workflow', 'workflow-ptc']);

const ctx = new cordis.Context();
try {
  await kit.mountAgentLoopTestDependencies(ctx, { workingDirectory: true });
  for (const id of ['subprocess-local', 'jobs-local', 'skill', 'commands', 'goal', 'user-questions', 'token-meter', 'subagent']) {
    await ctx.plugin((await load(`@deepseek-ai/dsh-${id}`)).default);
  }
  await ctx.plugin((await load('@deepseek-ai/dsh-cordis-host-runner')).CordisInspectRegistryService);
  // ponytail: mount the real registry with no web providers, not a network backend.
  await ctx.plugin((await load('@deepseek-ai/dsh-web')).default, { searchProvider: 'offline', fetchProvider: 'offline' });
  assert.deepEqual(ctx.llm.listProviders(), []);
  ctx.llm.registerAdapter(['fixture'], new class extends llm.LlmAdapter {}());
  await ctx.plugin(loader.default, { baseUrl: base.href });
  // Mirror dsh-app-boot's registration without starting its host/profile.
  ctx.loader.builtins.group = loader.Group;
  await ctx.plugin(registry.default, { default: 'vibe-code' });
  await ctx.loader.create(row);
  await ctx.loader.await();
  await kit.mountAgentLoopTestHarness(ctx);
  const { agent } = await ctx.agents.create({
    sessionId: 'vcm-t0-preflight', agentOptions: { provider: 'fixture', model: 'org/fast' },
    setup: async c => { await ctx.agentPresets.mount(c, 'vibe-code'); },
  });
  assert.equal(ctx.agentPresets.composedPreset(agent.ctx), 'vibe-code');
  assert.equal(ctx.tools.get('run_code', agent), undefined);
  assert.equal(ctx.tools.get('workflow', agent), undefined);
  console.log('VCM_PRESET_MOUNT_OK');

  const routerEntry = resolve('@aleixrocal/dsh-subagent-routing');
  const routerDir = await mkdtemp(new URL('./router-preflight-', import.meta.url));
  const routerCopy = join(routerDir, 'index.js');
  await cp(dirname(routerEntry), routerDir, { recursive: true });
  await writeFile(join(routerDir, 'package.json'), '{"type":"module"}');
  process.env.DSH_SUBAGENT_ROUTING_STATE = join(routerDir, 'state');
  const source = await readFile(routerCopy, 'utf8');
  const before = 'reasoning_effort: { type: ["string", "null"] }';
  const after = 'reasoning_effort: { oneOf: [{ type: "string" }, { type: "null" }] }';
  assert.equal(source.split(before).length, 2);
  await writeFile(routerCopy, source.replace(before, after));
  // ponytail: register HTTP handlers without listening; this checks Native tools, not Router UI.
  await ctx.plugin({ apply(c) { c.provide('webServer', { register: () => () => {} }); } });
  await ctx.plugin(await import(pathToFileURL(routerCopy).href), {
    levels: { flash: 'fixture/org/fast' }, efforts: { flash: 'low' },
  });
  assert.ok(ctx.tools.get('subagent_route', agent));
  assert.ok(ctx.tools.get('subagent_team_plan', agent));
  console.log('VCM_ROUTER_REGISTRATION_OK');
} catch (error) {
  console.error(error.message);
  if (error.details) console.error(JSON.stringify(error.details));
  process.exitCode = 1;
} finally {
  await ctx.fiber.dispose();
}
