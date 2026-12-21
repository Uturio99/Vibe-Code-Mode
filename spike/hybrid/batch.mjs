/**
 * Vibe Native Hybrid batch v1.
 *
 * Pure, read-only orchestration over a caller-supplied Native `read` boundary:
 *   runBatch(input, readWindow, signal) -> canonical JSON result
 *
 * The module never touches the filesystem, a shell, eval, PTC or a provider.
 * `readWindow({file_path, offset, limit})` returns the canonical Native read
 * result for that exact window. Permission, approval, guard, cancellation and
 * turn-conclusion decisions stay with that Native boundary.
 */

const MAX_BYTES = 8192;
const MAX_FILES = 8;
const DEFAULT_LIMIT = 80;
const MAX_FILE_LINES = 200;
const MAX_BATCH_LINES = 1600;
const DEFAULT_MAX_RESULTS = 20;
const MAX_RESULTS = 40;
const MAX_CONTEXT = 3;
const MAX_QUERY = 128;
const TOP_FIELDS = new Set(['operation', 'files', 'query', 'contextLines', 'maxResults']);
const FILE_FIELDS = new Set(['path', 'offset', 'limit']);
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/u;
const LINE_TRUNCATION_MARKER = /\.\.\. \(line truncated to \d+ chars\)$/u;
const ABORT_CODES = new Set(['ABORTED', 'ABORTED_BEFORE_DISPATCH', 'FS_ABORTED', 'ABORT_ERR']);
const DENY_CODES = new Set([
  'FS_PERMISSION_DENIED', 'FS_SANDBOX_DENIED', 'ACCESS_DENIED', 'PERMISSION_DENIED',
  'APPROVAL_REJECTED', 'APPROVAL_CANCELLED', 'APPROVAL_UNAVAILABLE', 'APPROVAL_DENIED',
  'FORBIDDEN', 'TOOL_DENIED', 'DENIED',
]);

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const issue = (fileIndex, code) => ({ fileIndex, code });
const jsonBytes = value => Buffer.byteLength(JSON.stringify(value), 'utf8');

function rejected(issues) {
  return {
    status: 'blocked',
    items: [],
    issues,
    truncated: false,
    coverage: { read: [], native: [], next: [] },
  };
}

function metadataError() {
  return {
    status: 'blocked',
    items: [],
    issues: [issue(0, 'metadata_budget_exceeded')],
    truncated: true,
    coverage: { read: [], native: [], next: [] },
  };
}

/** Request-shape validation only. This is not a permission boundary. */
function validPath(path) {
  if (typeof path !== 'string' || path.length === 0 || path.trim().length === 0) return false;
  if (CONTROL.test(path)) return false;
  if (path[0] === '/' || path[0] === '\\') return false; // absolute, UNC, device and root-relative forms
  if (/^[A-Za-z]:/u.test(path) || path.includes(':')) return false; // drive-letter forms and alternate data streams
  if (path === '~' || path.startsWith('~/') || path.startsWith('~\\')) return false; // Native home expansion
  return !path.split(/[\\/]/u).some(segment => segment === '..');
}

function validateInput(input) {
  const issues = [];
  if (!isRecord(input)) return { issues: [issue(0, 'invalid_input')] };

  for (const key of Object.keys(input)) {
    if (!TOP_FIELDS.has(key)) issues.push(issue(0, 'unknown_field'));
  }
  const { operation, files } = input;
  if (operation !== 'read_batch' && operation !== 'search') {
    return { issues: [issue(0, 'invalid_operation')] };
  }
  if (operation === 'read_batch') {
    if (Object.hasOwn(input, 'query') || Object.hasOwn(input, 'contextLines')) {
      issues.push(issue(0, 'field_not_allowed'));
    }
  } else {
    if (typeof input.query !== 'string') {
      issues.push(issue(0, 'invalid_query'));
    } else {
      const length = Array.from(input.query).length;
      if (length < 1 || length > MAX_QUERY) issues.push(issue(0, 'invalid_query'));
    }
  }

  let contextLines = 1;
  if (operation === 'search' && input.contextLines !== undefined) {
    if (!Number.isSafeInteger(input.contextLines) || input.contextLines < 0 || input.contextLines > MAX_CONTEXT) {
      issues.push(issue(0, 'invalid_context'));
    } else {
      contextLines = input.contextLines;
    }
  }
  let maxResults = DEFAULT_MAX_RESULTS;
  if (input.maxResults !== undefined) {
    if (!Number.isSafeInteger(input.maxResults) || input.maxResults < 1 || input.maxResults > MAX_RESULTS) {
      issues.push(issue(0, 'invalid_max_results'));
    } else {
      maxResults = input.maxResults;
    }
  }

  const entries = [];
  if (!Array.isArray(files) || files.length < 1) {
    issues.push(issue(0, 'invalid_files'));
  } else if (files.length > MAX_FILES) {
    issues.push(issue(0, 'too_many_files'));
  } else {
    let totalRequested = 0;
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      if (!isRecord(file)) {
        issues.push(issue(index, 'invalid_file'));
        continue;
      }
      let bad = false;
      for (const key of Object.keys(file)) {
        if (!FILE_FIELDS.has(key)) {
          issues.push(issue(index, 'unknown_field'));
          bad = true;
        }
      }
      if (!validPath(file.path)) {
        issues.push(issue(index, 'invalid_path'));
        bad = true;
      }
      let offset = 1;
      let limit = DEFAULT_LIMIT;
      if (file.offset !== undefined) {
        if (!Number.isSafeInteger(file.offset) || file.offset < 1) {
          issues.push(issue(index, 'invalid_window'));
          bad = true;
        } else {
          offset = file.offset;
        }
      }
      if (file.limit !== undefined) {
        if (!Number.isSafeInteger(file.limit) || file.limit < 1 || file.limit > MAX_FILE_LINES) {
          issues.push(issue(index, 'invalid_window'));
          bad = true;
        } else {
          limit = file.limit;
        }
      }
      if (!bad && offset > Number.MAX_SAFE_INTEGER - (limit - 1)) {
        issues.push(issue(index, 'invalid_window'));
        bad = true;
      }
      if (!bad) {
        totalRequested += limit;
        entries.push({ idx: index, path: file.path, offset, limit });
      }
    }
    if (totalRequested > MAX_BATCH_LINES) issues.push(issue(0, 'batch_limit_exceeded'));
  }

  if (issues.length > 0) return { issues };

  // Drop exactly identical, normalized requests; keep the first occurrence and its original index.
  const seen = new Set();
  const unique = [];
  for (const entry of entries) {
    const key = JSON.stringify([entry.path, entry.offset, entry.limit]);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(entry);
  }
  return {
    issues: [],
    entries: unique,
    config: { operation, query: operation === 'search' ? input.query : undefined, contextLines, maxResults },
  };
}

/** Map a Native failure to a small, safe issue code and an optional hard stop. */
function classifyFailure(result) {
  const info = isRecord(result?.error) && isRecord(result.error.info) ? result.error.info : {};
  const code = typeof info.code === 'string' ? info.code : '';
  const message = isRecord(result?.error) && typeof result.error.message === 'string' ? result.error.message : '';
  if (ABORT_CODES.has(code) || info.name === 'AbortError') return { code: 'aborted', stop: 'abort' };
  if (code === 'FS_NOT_FOUND') {
    return /^offset \d+ is out of range\b/u.test(message)
      ? { code: 'offset_beyond_eof', stop: null }
      : { code: 'file_not_found', stop: null };
  }
  if (DENY_CODES.has(code)) return { code: 'access_denied', stop: 'deny' };
  if (code === 'FS_NOT_TEXT') return { code: 'not_text', stop: null };
  if (code === 'FS_NOT_REGULAR_FILE') return { code: 'not_regular_file', stop: null };
  if (code === 'FS_TOO_LARGE') return { code: 'file_too_large', stop: null };
  return { code: 'read_failed', stop: null };
}

/** Re-check the pinned canonical read value. Anything unexpected is a safe failure, not content. */
function canonicalLines(result, entry) {
  if (!isRecord(result.value)) return undefined;
  const { lines, totalLines } = result.value;
  if (!Array.isArray(lines) || !Number.isSafeInteger(totalLines) || totalLines < 0) return undefined;
  if (lines.length > entry.limit) return undefined;
  const checked = [];
  let previous = 0;
  for (const line of lines) {
    if (!isRecord(line) || !Number.isSafeInteger(line.number) || typeof line.text !== 'string') return undefined;
    if (line.number < entry.offset || line.number > entry.offset + entry.limit - 1 || line.number > totalLines) return undefined;
    if (line.number <= previous) return undefined;
    previous = line.number;
    checked.push({ number: line.number, text: line.text });
  }
  return { lines: checked, totalLines };
}

function candidatesFor(entry, lines, operation, query, contextLines) {
  if (operation === 'read_batch') {
    return lines.map(line => ({
      path: entry.path, startLine: line.number, endLine: line.number, text: line.text,
    }));
  }
  if (lines.length === 0) return [];
  const firstLine = lines[0].number;
  const lastLine = lines[lines.length - 1].number;
  const ranges = [];
  for (const line of lines) {
    if (!line.text.includes(query)) continue;
    const startLine = Math.max(firstLine, line.number - contextLines);
    const endLine = Math.min(lastLine, line.number + contextLines);
    const previous = ranges[ranges.length - 1];
    if (previous !== undefined && startLine <= previous.endLine) {
      previous.endLine = Math.max(previous.endLine, endLine);
    } else {
      ranges.push({ startLine, endLine });
    }
  }
  return ranges.map(range => ({
    path: entry.path,
    startLine: range.startLine,
    endLine: range.endLine,
    text: lines
      .filter(line => line.number >= range.startLine && line.number <= range.endLine)
      .map(line => line.text)
      .join('\n'),
  }));
}

/**
 * @param {unknown} input - raw vibe_batch arguments
 * @param {(request: {file_path: string, offset: number, limit: number}) => Promise<object>} readWindow
 * @param {AbortSignal | undefined} signal
 */
export async function runBatch(input, readWindow, signal) {
  if (typeof readWindow !== 'function') return metadataError();

  let validated;
  try {
    validated = validateInput(input);
  } catch {
    return rejected([issue(0, 'invalid_input')]);
  }
  if (validated.issues.length > 0) return rejected(validated.issues);
  const { entries, config } = validated;
  const { operation, query, contextLines, maxResults } = config;

  const records = [];
  let stopped = null; // 'abort' | 'deny' | 'conclude'
  for (const entry of entries) {
    if (stopped !== null) {
      const code = stopped === 'deny' ? 'skipped_after_denial' : stopped === 'conclude' ? 'turn_concluded' : 'aborted';
      const reason = stopped === 'deny' ? 'after_denial' : stopped === 'conclude' ? 'after_conclusion' : 'after_abort';
      records.push({ kind: 'skipped', entry, code, reason });
      continue;
    }
    if (signal?.aborted === true) {
      records.push({ kind: 'issue', entry, code: 'aborted', aborted: true });
      stopped = 'abort';
      continue;
    }

    let result;
    try {
      result = await readWindow({ file_path: entry.path, offset: entry.offset, limit: entry.limit });
    } catch {
      if (signal?.aborted === true) {
        records.push({ kind: 'issue', entry, code: 'aborted', aborted: true });
        stopped = 'abort';
      } else {
        records.push({ kind: 'issue', entry, code: 'read_failed' });
      }
      continue;
    }

    // Cancellation wins over a value that arrived while the caller was already aborting.
    if (signal?.aborted === true) {
      records.push({ kind: 'issue', entry, code: 'aborted', aborted: true });
      stopped = 'abort';
      continue;
    }
    if (!isRecord(result)) {
      records.push({ kind: 'issue', entry, code: 'read_failed' });
      continue;
    }
    if (result.isError === true) {
      const failure = classifyFailure(result);
      records.push({
        kind: 'issue', entry, code: failure.code, ...(failure.stop === 'abort' ? { aborted: true } : {}),
      });
      if (failure.stop !== null) stopped = failure.stop;
      continue;
    }
    if (result.isError !== false) {
      records.push({ kind: 'issue', entry, code: 'read_failed' });
      continue;
    }
    const checked = canonicalLines(result, entry);
    if (checked === undefined) {
      records.push({ kind: 'issue', entry, code: 'read_failed' });
      continue;
    }
    const { lines, totalLines } = checked;
    const lastScanned = lines.length > 0 ? lines[lines.length - 1].number : entry.offset - 1;
    const effectiveEnd = Math.min(totalLines, entry.offset + entry.limit - 1);
    records.push({
      kind: 'success',
      entry,
      lines,
      totalLines,
      candidates: candidatesFor(entry, lines, operation, query, contextLines),
      lastScanned,
      nativeLimited: lastScanned < effectiveEnd,
      lineTruncated: lines.some(line => LINE_TRUNCATION_MARKER.test(line.text)),
    });
    if (result.concludesTurn === true) stopped = 'conclude';
  }

  const pool = [];
  for (let recordIndex = 0; recordIndex < records.length; recordIndex += 1) {
    const record = records[recordIndex];
    if (record.kind !== 'success') continue;
    for (const item of record.candidates) pool.push({ recordIndex, item });
  }

  const assemble = selectedCount => {
    const items = pool.slice(0, selectedCount).map(entry => entry.item);
    const chosenPerRecord = new Array(records.length).fill(0);
    for (let index = 0; index < selectedCount; index += 1) chosenPerRecord[pool[index].recordIndex] += 1;

    const issues = [];
    const read = [];
    const native = [];
    const next = [];
    let incomplete = false;
    let omitted = false;
    let stoppedEarly = false;

    for (let recordIndex = 0; recordIndex < records.length; recordIndex += 1) {
      const record = records[recordIndex];
      const entry = record.entry;
      if (record.kind === 'issue') {
        issues.push(issue(entry.idx, record.code));
        if (record.aborted === true) incomplete = true;
        continue;
      }
      if (record.kind === 'skipped') {
        issues.push(issue(entry.idx, record.code));
        next.push({ path: entry.path, offset: entry.offset, limit: entry.limit, reason: record.reason });
        stoppedEarly = true;
        continue;
      }

      read.push({ path: entry.path, offset: entry.offset, limit: entry.limit });
      native.push({
        fileIndex: entry.idx,
        totalLines: record.totalLines,
        returnedLines: record.lines.length,
        lastLine: record.lastScanned,
        limited: record.nativeLimited,
        lineTruncated: record.lineTruncated,
      });
      const chosen = chosenPerRecord[recordIndex];
      if (chosen < record.candidates.length) {
        omitted = true;
        const firstOmitted = record.candidates[chosen];
        const firstPool = pool.length > 0 && selectedCount === 0 && recordIndex === pool[0].recordIndex;
        next.push({
          path: entry.path,
          offset: firstOmitted.startLine,
          limit: entry.limit,
          reason: firstPool ? 'item_too_large' : 'not_returned',
        });
      } else if (record.lastScanned < record.totalLines) {
        // More file remains than this Native window returned (a requested-limit boundary or Native's own cap).
        let offset;
        let limit;
        if (operation === 'search') {
          const resume = record.lastScanned + 1;
          offset = Math.max(1, resume - contextLines);
          limit = Math.min(MAX_FILE_LINES, entry.limit + contextLines);
        } else {
          offset = record.lastScanned + 1;
          limit = entry.limit;
        }
        next.push({
          path: entry.path,
          offset,
          limit,
          reason: record.nativeLimited ? 'native_limit' : 'window_limit',
        });
        incomplete = true;
      }
      if (record.lineTruncated) incomplete = true;
    }

    const successCount = records.filter(record => record.kind === 'success').length;
    let status;
    if (issues.length === 0) {
      status = successCount > 0 ? 'ok' : 'blocked';
    } else if (successCount > 0) {
      status = 'partial';
    } else if (issues.every(entry => entry.code === 'offset_beyond_eof')) {
      status = 'partial';
    } else {
      status = 'blocked';
    }

    return {
      status,
      items,
      issues,
      truncated: omitted || incomplete || stoppedEarly || items.length < pool.length,
      coverage: { read, native, next },
    };
  };

  const upper = Math.max(0, Math.min(pool.length, maxResults));
  for (let selectedCount = upper; selectedCount >= 0; selectedCount -= 1) {
    const candidate = assemble(selectedCount);
    if (jsonBytes(candidate) <= MAX_BYTES) return candidate;
  }
  // Even zero items with this metadata do not fit: return a tiny, coded result without paths or content.
  return metadataError();
}
