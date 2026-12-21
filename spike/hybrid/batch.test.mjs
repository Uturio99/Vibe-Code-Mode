import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeCases } from './cases.mjs';
import { runBatch } from './batch.mjs';

const LIMIT = 8192;
const bytes = value => Buffer.byteLength(JSON.stringify(value), 'utf8');
const linesOf = text => text?.split(/\r?\n/u) ?? [];
const issue = (fileIndex, code) => ({ fileIndex, code });

function okRead(file_path, offset, sourceLines, requestedLimit = null) {
  const take = sourceLines.slice(offset - 1, offset - 1 + (requestedLimit ?? sourceLines.length));
  return {
    isError: false,
    value: {
      path: `C:\\fixture\\${file_path}`,
      offset,
      lines: take.map((text, index) => ({ number: offset + index, text })),
      totalLines: sourceLines.length,
    },
    content: [{ type: 'text', text: '<fixture native read envelope>' }],
  };
}

function failedRead(code, message) {
  return {
    isError: true,
    content: [{ type: 'text', text: `Error: ${message}` }],
    error: { message, ...(code === undefined ? {} : { info: { name: 'FsError', code } }) },
  };
}

/** A synthetic Native read boundary for the T1 oracle. It never touches the filesystem. */
function fixtureReader(files) {
  const calls = [];
  const sources = new Map(files.map(file => [file.path, file.content]));
  const reader = async request => {
    calls.push({ ...request });
    const { file_path, offset, limit } = request;
    if (file_path.includes('protected')) {
      return failedRead('FS_PERMISSION_DENIED', 'permission denied: RAW-DENIED-SENTINEL');
    }
    const content = sources.get(file_path);
    if (content === undefined) {
      return failedRead('FS_NOT_FOUND', `cannot read "${file_path}": not found`);
    }
    const sourceLines = linesOf(content);
    if (offset > sourceLines.length) {
      return failedRead('FS_NOT_FOUND', `offset ${offset} is out of range for "${file_path}" (${sourceLines.length} lines)`);
    }
    return okRead(file_path, offset, sourceLines, limit);
  };
  return { calls, reader };
}

/** A simple synthetic reader over named text contents, with optional per-path failures. */
function fileReader(files, failures = {}) {
  const calls = [];
  const reader = async request => {
    calls.push({ ...request });
    const { file_path, offset, limit } = request;
    if (Object.hasOwn(failures, file_path)) return failures[file_path](request);
    const source = files[file_path];
    if (source === undefined) {
      return failedRead('FS_NOT_FOUND', `cannot read "${file_path}": not found`);
    }
    const sourceLines = Array.isArray(source) ? source : linesOf(source);
    if (offset > sourceLines.length) {
      return failedRead('FS_NOT_FOUND', `offset ${offset} is out of range for "${file_path}" (${sourceLines.length} lines)`);
    }
    return okRead(file_path, offset, sourceLines, limit);
  };
  return { calls, reader };
}

function assertSafeResult(result, label = 'result') {
  assert.ok(result !== null && typeof result === 'object' && !Array.isArray(result), `${label}: object`);
  assert.deepEqual(Object.keys(result).sort(), ['coverage', 'issues', 'items', 'status', 'truncated'], label);
  assert.ok(['ok', 'partial', 'blocked'].includes(result.status), `${label}: status`);
  assert.equal(typeof result.truncated, 'boolean', `${label}: truncated`);
  assert.ok(Array.isArray(result.items) && Array.isArray(result.issues), `${label}: arrays`);
  for (const item of result.items) {
    assert.deepEqual(Object.keys(item).sort(), ['endLine', 'path', 'startLine', 'text'], `${label}: item shape`);
    assert.equal(typeof item.path, 'string');
    assert.ok(Number.isSafeInteger(item.startLine) && Number.isSafeInteger(item.endLine));
    assert.ok(item.startLine >= 1 && item.startLine <= item.endLine);
    assert.equal(typeof item.text, 'string');
  }
  for (const entry of result.issues) {
    assert.deepEqual(Object.keys(entry).sort(), ['code', 'fileIndex'], `${label}: issue shape`);
    assert.ok(Number.isSafeInteger(entry.fileIndex) && entry.fileIndex >= 0, `${label}: issue index`);
    assert.match(entry.code, /^[a-z][a-z0-9_]*$/u, `${label}: safe code`);
  }
  for (const key of ['read', 'native', 'next']) {
    assert.ok(Array.isArray(result.coverage?.[key]), `${label}: coverage.${key}`);
  }
  const json = JSON.stringify(result);
  assert.ok(Buffer.byteLength(json, 'utf8') <= LIMIT, `${label}: ${Buffer.byteLength(json, 'utf8')} > ${LIMIT}`);
  assert.deepEqual(JSON.parse(json), result, `${label}: valid JSON`);
  return json;
}

test('matches_fixture_and_keeps_budget', async () => {
  const cases = makeCases();
  assert.equal(cases.length, 12);
  for (const { id, files, request, expected } of cases) {
    const { calls, reader } = fixtureReader(files);
    const actual = await runBatch(request, reader, new AbortController().signal);
    const json = assertSafeResult(actual, id);
    assert.equal(actual.status, expected.status, `${id}: status`);
    assert.deepEqual(actual.items, expected.items, `${id}: items`);
    assert.deepEqual(actual.issues, expected.issues, `${id}: issues`);
    assert.equal(actual.truncated, expected.truncated, `${id}: truncated`);
    assert.deepEqual(actual.coverage.read, expected.coverage.read, `${id}: coverage.read`);
    assert.equal(actual.coverage.read.length + actual.issues.length, calls.length,
      `${id}: one read per attempted window; failures are issues`);
    if (id === 'access-denied' || id === 'file-not-found' || id === 'out-of-bounds-window') {
      assert.ok(!json.includes('RAW-DENIED-SENTINEL'), `${id}: no raw failure message`);
      assert.equal(json.includes('did not fit'), false);
    }
    for (const window of calls) {
      assert.deepEqual(Object.keys(window).sort(), ['file_path', 'limit', 'offset'], `${id}: exact Native read args`);
    }
  }
});

test('input_rejections_never_dispatch_or_echo_raw_paths', async () => {
  let dispatches = 0;
  const forbidden = async () => {
    dispatches += 1;
    throw new Error('MUST-NOT-DISPATCH');
  };
  const valid = (extra = {}) => ({ operation: 'read_batch', files: [{ path: 'safe.txt' }], ...extra });
  const bad = [
    [null, 'invalid_input'],
    [[], 'invalid_input'],
    [{ operation: 'read', files: [{ path: 'safe.txt' }] }, 'invalid_operation'],
    [{ operation: 'read_batch' }, 'invalid_files'],
    [{ operation: 'read_batch', files: [] }, 'invalid_files'],
    [{ operation: 'read_batch', files: Array.from({ length: 9 }, (_, index) => ({ path: `f${index}.txt` })) }, 'too_many_files'],
    [valid({ query: 'needle' }), 'field_not_allowed'],
    [valid({ contextLines: 0 }), 'field_not_allowed'],
    [valid({ extra: true }), 'unknown_field'],
    [valid({ sandbox_permissions: 'danger-full-access' }), 'unknown_field'],
    [{ operation: 'search', files: [{ path: 'safe.txt' }] }, 'invalid_query'],
    [{ operation: 'search', files: [{ path: 'safe.txt' }], query: '' }, 'invalid_query'],
    [{ operation: 'search', files: [{ path: 'safe.txt' }], query: 'x'.repeat(129) }, 'invalid_query'],
    [{ operation: 'search', files: [{ path: 'safe.txt' }], query: 5 }, 'invalid_query'],
    [{ operation: 'search', files: [{ path: 'safe.txt' }], query: 'x', contextLines: 4 }, 'invalid_context'],
    [{ operation: 'search', files: [{ path: 'safe.txt' }], query: 'x', contextLines: -1 }, 'invalid_context'],
    [{ operation: 'search', files: [{ path: 'safe.txt' }], query: 'x', contextLines: 1.5 }, 'invalid_context'],
    [{ operation: 'search', files: [{ path: 'safe.txt' }], query: 'x', maxResults: 0 }, 'invalid_max_results'],
    [{ operation: 'search', files: [{ path: 'safe.txt' }], query: 'x', maxResults: 41 }, 'invalid_max_results'],
    [{ operation: 'search', files: [{ path: 'safe.txt' }], query: 'x', maxResults: 2.5 }, 'invalid_max_results'],
    [valid(), 'x'],
    [{ operation: 'read_batch', files: [{ path: 'safe.txt', extra: 1 }] }, 'unknown_field'],
    [{ operation: 'read_batch', files: [{ path: 'C:\\Users\\secret.txt' }] }, 'invalid_path'],
    [{ operation: 'read_batch', files: [{ path: '/etc/passwd' }] }, 'invalid_path'],
    [{ operation: 'read_batch', files: [{ path: '\\\\server\\share\\secret.txt' }] }, 'invalid_path'],
    [{ operation: 'read_batch', files: [{ path: '\\secret.txt' }] }, 'invalid_path'],
    [{ operation: 'read_batch', files: [{ path: 'C:relative.txt' }] }, 'invalid_path'],
    [{ operation: 'read_batch', files: [{ path: '../secret.txt' }] }, 'invalid_path'],
    [{ operation: 'read_batch', files: [{ path: 'a/../../secret.txt' }] }, 'invalid_path'],
    [{ operation: 'read_batch', files: [{ path: 'a\\..\\secret.txt' }] }, 'invalid_path'],
    [{ operation: 'read_batch', files: [{ path: 'bad\u0000name.txt' }] }, 'invalid_path'],
    [{ operation: 'read_batch', files: [{ path: 'bad\nname.txt' }] }, 'invalid_path'],
    [{ operation: 'read_batch', files: [{ path: 'secret.txt:stream' }] }, 'invalid_path'],
    [{ operation: 'read_batch', files: [{ path: '~/.ssh/id_rsa' }] }, 'invalid_path'],
    [{ operation: 'read_batch', files: [{ path: '~/secret.txt' }] }, 'invalid_path'],
    [{ operation: 'read_batch', files: [{ path: '' }] }, 'invalid_path'],
    [{ operation: 'read_batch', files: [{ path: '   ' }] }, 'invalid_path'],
    [{ operation: 'read_batch', files: [{ path: 42 }] }, 'invalid_path'],
    [{ operation: 'read_batch', files: [{ path: 'safe.txt', offset: 0 }] }, 'invalid_window'],
    [{ operation: 'read_batch', files: [{ path: 'safe.txt', offset: -1 }] }, 'invalid_window'],
    [{ operation: 'read_batch', files: [{ path: 'safe.txt', offset: 1.5 }] }, 'invalid_window'],
    [{ operation: 'read_batch', files: [{ path: 'safe.txt', offset: Number.MAX_SAFE_INTEGER + 1 }] }, 'invalid_window'],
    [{ operation: 'read_batch', files: [{ path: 'safe.txt', limit: 0 }] }, 'invalid_window'],
    [{ operation: 'read_batch', files: [{ path: 'safe.txt', limit: 201 }] }, 'invalid_window'],
    [{ operation: 'read_batch', files: [{ path: 'safe.txt', limit: 2.5 }] }, 'invalid_window'],
    [{ operation: 'read_batch', files: [{ path: 'safe.txt', limit: '2' }] }, 'invalid_window'],
    [{ operation: 'read_batch', files: [{ path: 'safe.txt', offset: Number.MAX_SAFE_INTEGER, limit: 2 }] }, 'invalid_window'],
    [{ operation: 'read_batch', files: [{ path: 'ok.txt' }, { path: 'bad/../secret.txt' }] }, 'invalid_path'],
  ];
  for (const [input, expectedCode] of bad) {
    if (expectedCode === 'x') continue;
    const result = await runBatch(input, forbidden, new AbortController().signal);
    const json = assertSafeResult(result, `invalid ${expectedCode}`);
    assert.equal(result.status, 'blocked', `${expectedCode}: blocked`);
    assert.deepEqual(result.items, []);
    assert.equal(result.truncated, false);
    assert.deepEqual(result.coverage, { read: [], native: [], next: [] });
    assert.ok(result.issues.length >= 1, `${expectedCode}: has issue`);
    assert.ok(result.issues.some(entry => entry.code === expectedCode),
      `${expectedCode}: got ${JSON.stringify(result.issues)} for ${JSON.stringify(input)}`);
    assert.ok(!json.includes('secret'), `${expectedCode}: raw path not echoed`);
    assert.ok(!json.includes('passwd'), `${expectedCode}: raw path not echoed`);
    assert.ok(!json.includes('MUST-NOT-DISPATCH'), `${expectedCode}: raw throw not echoed`);
  }
  assert.equal(dispatches, 0, 'no rejected input may reach the Native read boundary');

  // Boundary values that the contract accepts.
  const accepted = [
    { operation: 'search', files: [{ path: 'ok.txt', offset: 1, limit: 200 }], query: 'q'.repeat(128), contextLines: 3, maxResults: 40 },
    { operation: 'search', files: [{ path: 'ok.txt' }], query: 'plain', contextLines: 0, maxResults: 1 },
  ];
  for (const input of accepted) {
    const { calls, reader } = fileReader({ 'ok.txt': 'nothing here' });
    const result = await runBatch(input, reader, new AbortController().signal);
    assertSafeResult(result, 'accepted boundary');
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], {
      file_path: 'ok.txt',
      offset: 1,
      limit: input.files[0].limit ?? 80,
    });
  }
});

test('duplicate_windows_read_once_and_keep_order', async () => {
  const { calls, reader } = fileReader({ 'dup.txt': 'a\nb\nc\nd', 'other.txt': 'x\ny' });
  const result = await runBatch({
    operation: 'read_batch',
    files: [
      { path: 'dup.txt' },
      { path: 'dup.txt', offset: 1, limit: 80 },
      { path: 'other.txt', limit: 1 },
      { path: 'other.txt', limit: 1 },
    ],
  }, reader, new AbortController().signal);
  assertSafeResult(result, 'dupes');
  assert.deepEqual(calls, [
    { file_path: 'dup.txt', offset: 1, limit: 80 },
    { file_path: 'other.txt', offset: 1, limit: 1 },
  ]);
  assert.deepEqual(result.coverage.read, [
    { path: 'dup.txt', offset: 1, limit: 80 },
    { path: 'other.txt', offset: 1, limit: 1 },
  ]);
  assert.deepEqual(result.items.map(item => item.text), ['a', 'b', 'c', 'd', 'x']);
  assert.equal(result.truncated, true, 'other.txt was clipped by its requested limit');
  assert.deepEqual(result.coverage.next, [{ path: 'other.txt', offset: 2, limit: 1, reason: 'window_limit' }]);
});

test('per_file_and_batch_line_limits_and_read_order', async () => {
  let active = 0;
  let peak = 0;
  const calls = [];
  const reader = async request => {
    active += 1;
    peak = Math.max(peak, active);
    calls.push({ ...request });
    await Promise.resolve();
    active -= 1;
    return okRead(request.file_path, request.offset, ['one', 'two'], request.limit);
  };
  const files = Array.from({ length: 8 }, (_, index) => ({ path: `eight-${index}.txt`, offset: 1, limit: 200 }));
  const result = await runBatch({ operation: 'read_batch', files }, reader, new AbortController().signal);
  assertSafeResult(result, 'eight max windows');
  assert.equal(calls.length, 8, 'one read per requested file');
  assert.equal(peak, 1, 'Native reads are sequential');
  assert.deepEqual(calls.map(call => call.file_path), files.map(file => file.path), 'request order preserved');
  assert.deepEqual(result.coverage.read, files.map(file => ({ path: file.path, offset: 1, limit: 200 })));
  assert.equal(result.coverage.read.reduce((sum, window) => sum + window.limit, 0), 1600);
  assert.equal(result.items.length, 16);
  assert.equal(result.status, 'ok');
});

test('deny_stops_batch_and_never_leaks_native_error_or_content', async () => {
  const failures = {
    'deny.txt': () => failedRead('FS_PERMISSION_DENIED', 'permission denied SENTINEL-DENY-RAW'),
  };
  const { calls, reader } = fileReader({ 'allow.txt': 'visible line', 'later.txt': 'LATER-SENTINEL-CONTENT' }, failures);
  const result = await runBatch({
    operation: 'read_batch',
    files: [{ path: 'allow.txt' }, { path: 'deny.txt' }, { path: 'later.txt' }],
  }, reader, new AbortController().signal);
  const json = assertSafeResult(result, 'deny');
  assert.deepEqual(calls.map(call => call.file_path), ['allow.txt', 'deny.txt'], 'no further read after denial');
  assert.deepEqual(result.items, [{ path: 'allow.txt', startLine: 1, endLine: 1, text: 'visible line' }]);
  assert.deepEqual(result.issues, [
    { fileIndex: 1, code: 'access_denied' },
    { fileIndex: 2, code: 'skipped_after_denial' },
  ]);
  assert.equal(result.status, 'partial');
  assert.equal(result.truncated, true);
  assert.deepEqual(result.coverage.read, [{ path: 'allow.txt', offset: 1, limit: 80 }]);
  assert.ok(!json.includes('SENTINEL-DENY-RAW'), 'Native error message is not exposed');
  assert.ok(!json.includes('LATER-SENTINEL-CONTENT'), 'later unread file is not exposed');
  assert.ok(result.coverage.next.some(entry => entry.path === 'later.txt' && entry.reason === 'after_denial' && entry.offset === 1));

  // A denial on the only request is blocked and not marked truncated.
  const single = fileReader({ 'deny.txt': 'ignore' }, failures);
  const blocked = await runBatch({ operation: 'read_batch', files: [{ path: 'deny.txt' }] }, single.reader, new AbortController().signal);
  assertSafeResult(blocked, 'single deny');
  assert.equal(blocked.status, 'blocked');
  assert.equal(blocked.truncated, false);
  assert.deepEqual(blocked.items, []);
  assert.deepEqual(blocked.issues, [{ fileIndex: 0, code: 'access_denied' }]);
});

test('missing_and_out_of_range_errors_are_isolated_but_denial_is_terminal', async () => {
  const failures = {
    'bounds.txt': request => failedRead('FS_NOT_FOUND', `offset ${request.offset} is out of range for "bounds.txt" (4 lines)`),
    'missing.txt': () => failedRead('FS_NOT_FOUND', 'cannot read "missing.txt": not found SENTINEL-MISSING-RAW'),
  };
  const { calls, reader } = fileReader({ 'first.txt': 'first visible', 'bounds.txt': 'a\nb\nc\nd', 'last.txt': 'last visible' }, failures);
  const result = await runBatch({
    operation: 'read_batch',
    files: [{ path: 'missing.txt' }, { path: 'first.txt' }, { path: 'bounds.txt', offset: 100, limit: 5 }, { path: 'last.txt' }],
  }, reader, new AbortController().signal);
  const json = assertSafeResult(result, 'mixed issues');
  assert.deepEqual(calls.map(call => call.file_path), ['missing.txt', 'first.txt', 'bounds.txt', 'last.txt']);
  assert.deepEqual(result.issues, [
    { fileIndex: 0, code: 'file_not_found' },
    { fileIndex: 2, code: 'offset_beyond_eof' },
  ]);
  assert.deepEqual(result.items.map(item => item.text), ['first visible', 'last visible']);
  assert.deepEqual(result.coverage.read, [
    { path: 'first.txt', offset: 1, limit: 80 },
    { path: 'last.txt', offset: 1, limit: 80 },
  ]);
  assert.equal(result.status, 'partial');
  assert.equal(result.truncated, false);
  assert.ok(!json.includes('SENTINEL-MISSING-RAW'));
});

test('abort_before_and_during_reading_never_dispatches_further', async () => {
  // Already cancelled before the first read.
  const before = new AbortController();
  before.abort();
  let zeroCalls = 0;
  const never = async () => {
    zeroCalls += 1;
    throw new Error('cancelled');
  };
  const result = await runBatch({
    operation: 'read_batch',
    files: [{ path: 'a.txt' }, { path: 'b.txt' }],
  }, never, before.signal);
  const json = assertSafeResult(result, 'pre-aborted');
  assert.equal(zeroCalls, 0);
  assert.equal(result.status, 'blocked');
  assert.deepEqual(result.items, []);
  assert.deepEqual(result.issues, [{ fileIndex: 0, code: 'aborted' }, { fileIndex: 1, code: 'aborted' }]);
  assert.equal(result.truncated, true);
  assert.deepEqual(result.coverage.read, []);
  assert.ok(result.coverage.next.every(entry => entry.reason === 'after_abort'));
  assert.ok(!json.includes('cancelled'));

  // Cancelled while the first Native read is in flight: its value is discarded and no second read starts.
  const during = new AbortController();
  const calls = [];
  const reader = async request => {
    calls.push(request.file_path);
    during.abort();
    return okRead(request.file_path, request.offset, ['ABORTED-RAW-LINE'], request.limit);
  };
  const stopped = await runBatch({
    operation: 'read_batch',
    files: [{ path: 'a.txt' }, { path: 'b.txt' }],
  }, reader, during.signal);
  const stoppedJson = assertSafeResult(stopped, 'aborted mid read');
  assert.deepEqual(calls, ['a.txt']);
  assert.equal(stopped.status, 'blocked');
  assert.deepEqual(stopped.items, []);
  assert.deepEqual(stopped.issues, [{ fileIndex: 0, code: 'aborted' }, { fileIndex: 1, code: 'aborted' }]);
  assert.equal(stopped.truncated, true);
  assert.ok(!stoppedJson.includes('ABORTED-RAW-LINE'));

  // A Native cancellation error also ends the loop without a retry.
  const cancelCalls = [];
  const errorReader = async request => {
    cancelCalls.push(request.file_path);
    return failedRead('FS_ABORTED', 'read aborted ABORTED-ERROR-RAW');
  };
  const cancelled = await runBatch({
    operation: 'read_batch',
    files: [{ path: 'a.txt' }, { path: 'b.txt' }],
  }, errorReader, new AbortController().signal);
  const cancelledJson = assertSafeResult(cancelled, 'aborted error');
  assert.deepEqual(cancelCalls, ['a.txt']);
  assert.equal(cancelled.status, 'blocked');
  assert.deepEqual(cancelled.issues, [{ fileIndex: 0, code: 'aborted' }, { fileIndex: 1, code: 'aborted' }]);
  assert.ok(!cancelledJson.includes('ABORTED-ERROR-RAW'));
});

test('turn_conclusion_stops_further_reads', async () => {
  const calls = [];
  const reader = async request => {
    calls.push(request.file_path);
    return { ...okRead(request.file_path, request.offset, ['first visible'], request.limit), concludesTurn: true };
  };
  const result = await runBatch({
    operation: 'read_batch',
    files: [{ path: 'a.txt' }, { path: 'b.txt' }],
  }, reader, new AbortController().signal);
  assertSafeResult(result, 'conclusion');
  assert.deepEqual(calls, ['a.txt']);
  assert.equal(result.status, 'partial');
  assert.equal(result.truncated, true);
  assert.deepEqual(result.items, [{ path: 'a.txt', startLine: 1, endLine: 1, text: 'first visible' }]);
  assert.deepEqual(result.issues, [{ fileIndex: 1, code: 'turn_concluded' }]);
  assert.deepEqual(result.coverage.read, [{ path: 'a.txt', offset: 1, limit: 80 }]);
  assert.deepEqual(result.coverage.next, [{ path: 'b.txt', offset: 1, limit: 80, reason: 'after_conclusion' }]);
});

test('search_is_literal_case_sensitive_and_bounded_to_read_window', async () => {
  const content = [
    'alpha',
    'needle first',
    'between',
    'needle second',
    'filler five',
    'filler six',
    'filler seven',
    'needle third',
    'tail nine',
    'tail ten',
    'tail eleven',
  ].join('\n');
  const { reader } = fileReader({ 'search.txt': content });
  const result = await runBatch({
    operation: 'search', files: [{ path: 'search.txt' }], query: 'needle',
  }, reader, new AbortController().signal);
  assertSafeResult(result, 'search merged');
  assert.equal(result.status, 'ok');
  assert.equal(result.truncated, false);
  assert.deepEqual(result.items, [
    { path: 'search.txt', startLine: 1, endLine: 5, text: ['alpha', 'needle first', 'between', 'needle second', 'filler five'].join('\n') },
    { path: 'search.txt', startLine: 7, endLine: 9, text: ['filler seven', 'needle third', 'tail nine'].join('\n') },
  ]);

  const caseSensitive = await runBatch({
    operation: 'search', files: [{ path: 'search.txt' }], query: 'NEEDLE',
  }, reader, new AbortController().signal);
  assertSafeResult(caseSensitive, 'case sensitive');
  assert.deepEqual(caseSensitive.items, []);
  assert.equal(caseSensitive.status, 'ok');
  assert.equal(caseSensitive.truncated, false);

  // Query only matches a line outside the requested read window (the fixture's query-outside-window case).
  const windowed = fileReader({ 'windowed.txt': 'line one filler\nline two filler\nline three target match\nline four end' });
  const outside = await runBatch({
    operation: 'search',
    files: [{ path: 'windowed.txt', offset: 1, limit: 2 }],
    query: 'target',
  }, windowed.reader, new AbortController().signal);
  assertSafeResult(outside, 'outside window');
  assert.deepEqual(outside.items, []);
  assert.equal(outside.truncated, true);
  assert.deepEqual(outside.coverage.next, [{ path: 'windowed.txt', offset: 2, limit: 3, reason: 'window_limit' }]);

  // Following the continuation pointer recovers the target with its configured context.
  const next = outside.coverage.next[0];
  const followed = await runBatch({
    operation: 'search',
    files: [{ path: next.path, offset: next.offset, limit: next.limit }],
    query: 'target',
  }, windowed.reader, new AbortController().signal);
  assertSafeResult(followed, 'outside window followed');
  assert.deepEqual(followed.items, [{
    path: 'windowed.txt', startLine: 2, endLine: 4,
    text: 'line two filler\nline three target match\nline four end',
  }]);
  assert.equal(followed.truncated, false);

  // Context is clipped to the read window and contextLines: 0 returns only matching lines.
  const clipped = await runBatch({
    operation: 'search',
    files: [{ path: 'search.txt', offset: 2, limit: 4 }],
    query: 'needle', contextLines: 3,
  }, reader, new AbortController().signal);
  assertSafeResult(clipped, 'clipped context');
  assert.deepEqual(clipped.items, [{
    path: 'search.txt', startLine: 2, endLine: 5,
    text: ['needle first', 'between', 'needle second', 'filler five'].join('\n'),
  }]);
  const narrow = await runBatch({
    operation: 'search', files: [{ path: 'search.txt' }], query: 'needle', contextLines: 0,
  }, reader, new AbortController().signal);
  assert.deepEqual(narrow.items.map(item => [item.startLine, item.endLine]), [[2, 2], [4, 4], [8, 8]]);
  assert.equal(narrow.items[0].text, 'needle first');
});

test('max_results_truncation_recovers_every_omitted_line', async () => {
  const source = Array.from({ length: 12 }, (_, index) => `row ${String(index + 1).padStart(2, '0')}`);
  const { reader } = fileReader({ 'rows.txt': source });
  const first = await runBatch({
    operation: 'read_batch', files: [{ path: 'rows.txt', offset: 1, limit: 12 }], maxResults: 4,
  }, reader, new AbortController().signal);
  assertSafeResult(first, 'maxResults first');
  assert.equal(first.status, 'ok');
  assert.equal(first.truncated, true);
  assert.deepEqual(first.items.map(item => item.text), source.slice(0, 4));
  assert.deepEqual(first.coverage.read, [{ path: 'rows.txt', offset: 1, limit: 12 }]);
  assert.deepEqual(first.coverage.native, [{
    fileIndex: 0, totalLines: 12, returnedLines: 12, lastLine: 12, limited: false, lineTruncated: false,
  }]);
  assert.deepEqual(first.coverage.next, [{ path: 'rows.txt', offset: 5, limit: 12, reason: 'not_returned' }]);

  const recovered = [...first.items.map(item => item.text)];
  let pointer = first.coverage.next[0];
  let rounds = 1;
  while (pointer !== undefined) {
    const next = await runBatch({
      operation: 'read_batch', files: [{ path: pointer.path, offset: pointer.offset, limit: pointer.limit }], maxResults: 4,
    }, reader, new AbortController().signal);
    assertSafeResult(next, `maxResults round ${rounds + 1}`);
    recovered.push(...next.items.map(item => item.text));
    pointer = next.coverage.next.find(entry => entry.reason === 'not_returned');
    rounds += 1;
    assert.ok(rounds < 12, 'continuation makes progress and terminates');
  }
  assert.deepEqual(recovered, source);
  assert.equal(new Set(recovered).size, source.length);

  // The default maxResults is 20, and a plain read that hits EOF is not marked truncated.
  const many = Array.from({ length: 25 }, (_, index) => `default-${index + 1}`);
  const { reader: manyReader } = fileReader({ 'many.txt': many });
  const byDefault = await runBatch({
    operation: 'read_batch', files: [{ path: 'many.txt', limit: 25 }],
  }, manyReader, new AbortController().signal);
  assertSafeResult(byDefault, 'default max results');
  assert.equal(byDefault.items.length, 20);
  assert.equal(byDefault.truncated, true);
  assert.equal(byDefault.coverage.next[0].offset, 21);
});

test('byte_budget_truncation_recovers_whole_lines_without_splitting_json', async () => {
  const source = Array.from({ length: 16 }, (_, index) => `row-${String(index + 1).padStart(2, '0')}:${'x'.repeat(700)}`);
  const { reader } = fileReader({ 'long.txt': source });
  const first = await runBatch({
    operation: 'read_batch', files: [{ path: 'long.txt', offset: 1, limit: 16 }], maxResults: 40,
  }, reader, new AbortController().signal);
  const firstJson = assertSafeResult(first, 'byte budget first');
  assert.equal(first.status, 'ok');
  assert.equal(first.truncated, true);
  assert.ok(first.items.length > 0 && first.items.length < source.length, `got ${first.items.length} items`);
  assert.deepEqual(first.items.map(item => item.text), source.slice(0, first.items.length));
  assert.equal(first.coverage.read.length, 1, 'the whole window was read once');
  const firstOmitted = source[first.items.length];
  assert.ok(!firstJson.includes(firstOmitted), 'unreturned text is absent from the JSON result');
  assert.deepEqual(first.coverage.next, [{
    path: 'long.txt', offset: first.items.length + 1, limit: 16, reason: 'not_returned',
  }]);

  const recovered = first.items.map(item => item.text);
  let pointer = first.coverage.next[0];
  let rounds = 1;
  while (pointer !== undefined) {
    const next = await runBatch({
      operation: 'read_batch', files: [{ path: pointer.path, offset: pointer.offset, limit: pointer.limit }], maxResults: 40,
    }, reader, new AbortController().signal);
    const json = assertSafeResult(next, `byte budget round ${rounds + 1}`);
    assert.ok(json.length <= LIMIT);
    assert.ok(next.items.length > 0, 'each continuation returns at least one whole line');
    recovered.push(...next.items.map(item => item.text));
    pointer = next.coverage.next.find(entry => entry.reason === 'not_returned');
    rounds += 1;
    assert.ok(rounds < 16, 'continuation makes progress and terminates');
  }
  assert.deepEqual(recovered, source);
  assert.equal(new Set(recovered).size, source.length);
});

test('utf8_budget_keeps_whole_characters_and_valid_json', async () => {
  const source = Array.from({ length: 12 }, (_, index) =>
    `Việt-${index + 1}-✨-` + '🇻🇳'.repeat(110));
  const { reader } = fileReader({ 'unicode.txt': source });
  const result = await runBatch({
    operation: 'read_batch', files: [{ path: 'unicode.txt', offset: 1, limit: 12 }], maxResults: 40,
  }, reader, new AbortController().signal);
  const json = assertSafeResult(result, 'utf8 budget');
  assert.equal(result.truncated, true);
  assert.ok(result.items.length > 0 && result.items.length < source.length);
  assert.deepEqual(result.items.map(item => item.text), source.slice(0, result.items.length));
  for (const item of result.items) {
    assert.equal(item.text, source[item.startLine - 1], 'whole UTF-16/UTF-8 characters survive');
    assert.ok(!item.text.includes('\uFFFD'));
  }
  assert.ok(!json.includes('\uFFFD'));
  assert.equal(result.coverage.next[0].offset, result.items.length + 1);
  assert.ok(Buffer.byteLength(json, 'utf8') <= LIMIT);
});

test('oversized_item_and_metadata_fail_small_and_clear', async () => {
  const huge = 'Z'.repeat(9000);
  const { reader } = fileReader({ 'huge.txt': huge });
  const itemTooLarge = await runBatch({
    operation: 'read_batch', files: [{ path: 'huge.txt' }],
  }, reader, new AbortController().signal);
  const json = assertSafeResult(itemTooLarge, 'oversized item');
  assert.deepEqual(itemTooLarge.items, []);
  assert.equal(itemTooLarge.truncated, true);
  assert.equal(itemTooLarge.status, 'ok');
  assert.equal(itemTooLarge.coverage.read.length, 1);
  assert.deepEqual(itemTooLarge.coverage.next, [{ path: 'huge.txt', offset: 1, limit: 80, reason: 'item_too_large' }]);
  assert.ok(!json.includes('Z'.repeat(100)));

  const files = {};
  const requestFiles = [];
  for (let index = 0; index < 8; index += 1) {
    const path = `meta/${'a'.repeat(1100)}/f${index}.txt`;
    files[path] = [`tiny line ${index}`];
    requestFiles.push({ path, limit: 1 });
  }
  const { reader: metadataReader } = fileReader(files);
  const metadata = await runBatch({
    operation: 'read_batch', files: requestFiles,
  }, metadataReader, new AbortController().signal);
  const metadataJson = assertSafeResult(metadata, 'metadata budget');
  assert.equal(metadata.status, 'blocked');
  assert.equal(metadata.truncated, true);
  assert.deepEqual(metadata.items, []);
  assert.deepEqual(metadata.issues, [{ fileIndex: 0, code: 'metadata_budget_exceeded' }]);
  assert.deepEqual(metadata.coverage, { read: [], native: [], next: [] });
  assert.ok(!metadataJson.includes('a'.repeat(100)), 'oversized metadata is not echoed');
});

test('native_limited_window_reports_limit_and_continuation_recovers', async () => {
  const source = Array.from({ length: 10 }, (_, index) => `line-${index + 1}`);
  const calls = [];
  // Simulates Native returning fewer lines than requested (for example its byte cap) while totalLines is known.
  const reader = async ({ file_path, offset, limit }) => {
    calls.push({ file_path, offset, limit });
    const start = offset - 1;
    const count = Math.max(0, Math.min(2, Math.min(limit, source.length - start)));
    return {
      isError: false,
      value: {
        path: `C:\\fixture\\${file_path}`,
        offset,
        lines: Array.from({ length: count }, (_, index) => ({ number: offset + index, text: source[start + index] })),
        totalLines: source.length,
      },
      content: [{ type: 'text', text: '<capped native envelope>' }],
    };
  };
  const first = await runBatch({
    operation: 'read_batch', files: [{ path: 'limited.txt', offset: 1, limit: 10 }],
  }, reader, new AbortController().signal);
  assertSafeResult(first, 'native limited first');
  assert.equal(first.status, 'ok');
  assert.equal(first.truncated, true);
  assert.deepEqual(first.items.map(item => item.text), ['line-1', 'line-2']);
  assert.deepEqual(first.coverage.read, [{ path: 'limited.txt', offset: 1, limit: 10 }]);
  assert.deepEqual(first.coverage.native, [{
    fileIndex: 0, totalLines: 10, returnedLines: 2, lastLine: 2, limited: true, lineTruncated: false,
  }]);
  assert.deepEqual(first.coverage.next, [{ path: 'limited.txt', offset: 3, limit: 10, reason: 'native_limit' }]);

  const recovered = first.items.map(item => item.text);
  let pointer = first.coverage.next[0];
  let rounds = 1;
  while (pointer !== undefined) {
    const next = await runBatch({
      operation: 'read_batch', files: [{ path: pointer.path, offset: pointer.offset, limit: pointer.limit }],
    }, reader, new AbortController().signal);
    assertSafeResult(next, `native limited round ${rounds + 1}`);
    recovered.push(...next.items.map(item => item.text));
    if (pointer.offset === 1) assert.equal(next.coverage.native[0].limited, true);
    pointer = next.coverage.next[0];
    rounds += 1;
    assert.ok(rounds < 10);
  }
  assert.deepEqual(recovered, source);
  assert.equal(calls.length, 5);
});

test('native_line_truncation_and_malformed_or_failed_reads_become_safe_codes', async () => {
  const truncatedLine = {
    isError: false,
    value: { path: 'C:\\fixture\\capped.txt', offset: 1, lines: [{ number: 1, text: 'abcd... (line truncated to 4 chars)' }], totalLines: 1 },
    content: [{ type: 'text', text: '<native capped line>' }],
  };
  const lineReader = async () => truncatedLine;
  const capped = await runBatch({
    operation: 'read_batch', files: [{ path: 'capped.txt' }],
  }, lineReader, new AbortController().signal);
  assertSafeResult(capped, 'line truncated');
  assert.equal(capped.status, 'ok');
  assert.equal(capped.truncated, true);
  assert.equal(capped.coverage.native[0].lineTruncated, true);
  assert.equal(capped.coverage.native[0].limited, false);
  assert.deepEqual(capped.coverage.next, []);
  assert.equal(capped.items[0].text, 'abcd... (line truncated to 4 chars)');

  const outcomes = {
    'throw.txt': () => { throw new Error('RAW-THROW-SENTINEL'); },
    'malformed.txt': () => ({ isError: false, value: { path: 'malformed.txt', offset: 1, lines: 'not-an-array', totalLines: 2 }, content: [] }),
    'binary.txt': () => failedRead('FS_NOT_TEXT', 'binary content RAW-BINARY-SENTINEL'),
    'dir.txt': () => failedRead('FS_NOT_REGULAR_FILE', 'not a regular file RAW-DIR-SENTINEL'),
    'ok.txt': () => okRead('ok.txt', 1, ['still readable'], 80),
  };
  const calls = [];
  const mixed = async request => {
    calls.push(request.file_path);
    return outcomes[request.file_path]();
  };
  const result = await runBatch({
    operation: 'search',
    files: Object.keys(outcomes).map(path => ({ path })),
    query: 'readable',
  }, mixed, new AbortController().signal);
  const json = assertSafeResult(result, 'mixed native failures');
  assert.equal(calls.length, 5, 'ordinary failures do not become retries');
  assert.deepEqual(result.issues, [
    { fileIndex: 0, code: 'read_failed' },
    { fileIndex: 1, code: 'read_failed' },
    { fileIndex: 2, code: 'not_text' },
    { fileIndex: 3, code: 'not_regular_file' },
  ]);
  assert.deepEqual(result.items, [{ path: 'ok.txt', startLine: 1, endLine: 1, text: 'still readable' }]);
  assert.equal(result.status, 'partial');
  for (const sentinel of ['RAW-THROW-SENTINEL', 'RAW-BINARY-SENTINEL', 'RAW-DIR-SENTINEL', 'not-an-array']) {
    assert.ok(!json.includes(sentinel), `raw failure detail ${sentinel} is absent`);
  }
});
