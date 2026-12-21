import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeCases } from './cases.mjs';

const cases = makeCases();
const lines = text => text?.split(/\r?\n/u) ?? [];

test('fixture IDs are unique and the sparse workload contains eight 80-line files', () => {
  assert.equal(new Set(cases.map(c => c.id)).size, cases.length);
  const sparse = cases.find(c => c.id === 'eight-files-many-lines');
  assert.deepEqual(sparse.files.map(f => lines(f.content).length), Array(8).fill(80));
});

for (const { id, files, request, expected } of cases) {
  test(`fixture contract: ${id}`, () => {
    assert.ok(['read_batch', 'search'].includes(request.operation));
    assert.ok(request.files.length >= 1 && request.files.length <= 8);
    assert.deepEqual(request.files.map(f => f.path), files.map(f => f.path));
    assert.equal(new Set(files.map(f => f.path)).size, files.length);
    assert.ok(['ok', 'partial', 'blocked'].includes(expected.status));
    assert.ok(Buffer.byteLength(JSON.stringify(expected), 'utf8') <= 8192);
    for (const issue of expected.issues) {
      assert.deepEqual(Object.keys(issue).sort(), ['code', 'fileIndex']);
      assert.ok(Number.isInteger(issue.fileIndex) && files[issue.fileIndex]);
    }

    const expectedReads = [];
    for (const [index, file] of files.entries()) {
      const window = request.files[index];
      const { offset = 1, limit = 80 } = window;
      assert.doesNotMatch(file.path, /^(?:[\\/]|[a-z]:)|(?:^|[\\/])\.\.(?:[\\/]|$)|[:\x00-\x1f]/iu);
      assert.ok(Number.isSafeInteger(offset) && offset >= 1);
      assert.ok(Number.isSafeInteger(limit) && limit >= 1 && limit <= 200);
      const source = lines(file.content);
      const observed = source.slice(offset - 1, offset - 1 + limit);
      const items = expected.items.filter(item => item.path === file.path);
      if (expected.issues.some(issue => issue.fileIndex === index)) {
        assert.equal(items.length, 0);
        continue;
      }
      expectedReads.push({ path: file.path, offset, limit });
      const matches = observed.flatMap((text, n) => text.includes(request.query) ? [offset + n] : []);
      if (request.operation === 'search') assert.ok(request.query.length >= 1 && request.query.length <= 128);
      const radius = request.contextLines ?? 1;
      const covered = new Set();
      let last = offset - 1;
      for (const item of items) {
        assert.deepEqual(Object.keys(item).sort(), ['endLine', 'path', 'startLine', 'text']);
        assert.ok(item.startLine > last && item.startLine <= item.endLine && item.endLine < offset + observed.length);
        assert.equal(item.text, source.slice(item.startLine - 1, item.endLine).join('\n'));
        for (let n = item.startLine; n <= item.endLine; n++) covered.add(n);
        last = item.endLine;
      }
      assert.deepEqual([...covered], observed.flatMap((_, n) =>
        request.operation === 'read_batch' || matches.some(m => Math.abs(m - offset - n) <= radius) ? [offset + n] : []));
    }
    assert.deepEqual(expected.coverage.read, expectedReads);
  });
}

test('outside-window query only matches on an unread line', () => {
  const c = cases.find(f => f.id === 'query-outside-window');
  assert.equal(c.request.operation, 'search');
  assert.deepEqual(lines(c.files[0].content).flatMap((line, i) => line.includes(c.request.query) ? [i + 1] : []), [3]);
  assert.deepEqual(c.expected.items, []);
  assert.equal(c.expected.truncated, true);
});
