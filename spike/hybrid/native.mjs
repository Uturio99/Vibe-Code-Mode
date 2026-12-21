import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runBatch } from './batch.mjs';

// Resolve DSH peer APIs from the running installation, never from npm or a provider.
const requireFromDsh = createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json'));
const loadDsh = name => import(pathToFileURL(requireFromDsh.resolve(name)).href);
const { HarnessError } = await loadDsh('@deepseek-ai/dsh-llm');

class ReadNotDeclaredError extends HarnessError {
  constructor(message) {
    super(message, 'READ_NOT_DECLARED');
    this.name = 'ReadNotDeclaredError';
  }
}

export const inject = ['tools'];

/**
 * Opt-in T3 integration. The only data path is:
 * model -> vibe_batch -> runBatch -> this agent's declared Native read -> runBatch -> bounded result.
 * No filesystem, shell, PTC runtime, eval, cache, logger or model provider is used by this file.
 */
export function apply(ctx) {
  function requireDeclaredRead(exec) {
    const declared = exec.toolStep?.declarations?.find(definition => definition.name === 'read');
    if (
      exec.agent === undefined
      || exec.toolStep === undefined
      || exec.toolStep.agent !== exec.agent
      || declared === undefined
      || ctx.tools.get('read', exec.agent) !== declared
    ) {
      throw new ReadNotDeclaredError('vibe_batch requires the current declared Native read tool for this caller and ToolStep');
    }
    return declared;
  }

  ctx.tools.register({
    name: 'vibe_batch',
    description: [
      'Read-only bounded batch over existing text files through Native read, or literal case-sensitive search inside the requested read windows.',
      'read_batch returns one item per returned Native line; search returns merged context ranges (default contextLines 1).',
      'At most 8 files, 200 lines per file, 1600 requested lines per batch, 40 returned items; the JSON result stays within 8192 UTF-8 bytes.',
      'The result is {status, items, issues, truncated, coverage}; coverage.next lists follow-up windows for unreturned or unscanned portions.',
      'Input validation is not a permission boundary: the Native read tool and its guards/approval/cancellation policy decide access. No file writes or command execution.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        operation: {
          type: 'string',
          description: 'read_batch for numbered lines, or search for literal text only within the requested windows.',
        },
        files: {
          type: 'array',
          description: 'Ordered requests: 1-8 {path, offset?, limit?}. Paths are relative to the caller workspace; offset defaults to 1 and limit to 80 (max 200).',
          items: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'Relative path to an existing text file.' },
              offset: { type: 'integer', description: 'First 1-based line to request (default 1).' },
              limit: { type: 'integer', description: 'Requested line count (default 80, maximum 200).' },
            },
            additionalProperties: true,
          },
        },
        query: {
          type: 'string',
          description: 'search only: literal case-sensitive text, 1-128 characters. read_batch rejects this field.',
        },
        contextLines: {
          type: 'integer',
          description: 'search only: 0-3 surrounding lines per match (default 1); overlap is merged. read_batch rejects this field.',
        },
        maxResults: {
          type: 'integer',
          description: 'Maximum returned whole items, 1-40 (default 20). Omitted lines remain available through coverage.next.',
        },
      },
      additionalProperties: true,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }],
    },
    async execute(args, exec) {
      // A missing, replaced, undeclared or out-of-scope read is a ToolContext failure, not a batch issue.
      requireDeclaredRead(exec);
      let nestedReads = 0;

      const readWindow = async request => {
        // Re-check before every sequential Native call: the registry may have changed under the batch.
        requireDeclaredRead(exec);
        nestedReads += 1;
        const callId = `hybrid-read-${exec.callId}-${nestedReads}`;
        let reply;
        try {
          reply = await ctx.tools.execute({
            agent: exec.agent,
            toolStep: exec.toolStep,
            signal: exec.signal,
            calls: [{
              type: 'tool-call',
              id: callId,
              name: 'read',
              arguments: JSON.stringify({
                file_path: request.file_path,
                offset: request.offset,
                limit: request.limit,
              }),
            }],
          });
        } catch {
          // Never expose a thrown Native error/message. Cancellation still wins in runBatch.
          return {
            isError: true,
            content: [{ type: 'text', text: 'Error: Native read dispatch unavailable' }],
            error: {
              message: 'Native read dispatch unavailable',
              info: { name: 'HybridDispatchError', code: exec.signal?.aborted === true ? 'FS_ABORTED' : 'HYBRID_DISPATCH_FAILED' },
            },
          };
        }

        if (
          reply === null || typeof reply !== 'object' || !Array.isArray(reply.results)
          || reply.results.length !== 1 || reply.results[0]?.callId !== callId
          || reply.results[0]?.result === null || typeof reply.results[0]?.result !== 'object'
          || typeof reply.results[0].result.isError !== 'boolean'
        ) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Error: Native read dispatch unavailable' }],
            error: {
              message: 'Native read dispatch unavailable',
              info: { name: 'HybridDispatchError', code: 'HYBRID_DISPATCH_FAILED' },
            },
          };
        }
        const nested = reply.results[0].result;
        // A result that arrived after caller cancellation is dropped by runBatch; do not forward its side effects.
        if (exec.signal?.aborted === true) return nested;

        // Forward the nested result's own context messages exactly once, without the batch-level duplicate.
        for (const message of nested.additionalContexts ?? []) exec.deferContext(message);
        if (nested.concludesTurn === true || reply.concluded === true) exec.concludeTurn();
        return nested;
      };

      return runBatch(args, readWindow, exec.signal);
    },
  });
}
