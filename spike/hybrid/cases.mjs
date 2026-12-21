/**
 * Test case fixtures for vibe_batch baseline validation.
 *
 * Each case: { id, files, request, expected }
 * — data is synthetic and answers are static, independent of v1 code.
 * — small per file (4 lines max), responses verified by content path + line numbers.
 *
 * Case types covered:
 *   1. Simple match (2 files)
 *   2. 8 files, many lines, few matches
 *   3. Overlapping content between two files
 *   4. No-match query across existing files
 *   5. Out-of-bounds window (offset beyond EOF)
 *   6. Read-limit boundary (limit equals file size)
 *   7. CRLF line endings in content
 *   8. Vietnamese diacritics + emoji
 *   9. Single very long line (~5000+ chars)
 *  10. Access denied scenario
 *  11. File-not-found scenario
 */

const readLimit = 80;
const search = (query, paths, contextLines = 0) => ({
  operation: 'search', query, contextLines, files: paths.map(path => ({ path })),
});

/** -- case 1: simple two-file match --------------------------------------- */
const c1aContent = `line one
hello from alpha
third line
fourth line`;

const c1bContent = `begin b
second b
hello inside beta
end b`;

/** -- case 2: eight files, many lines, few matches ------------------------ */
const c2Base = (id) =>
  Array.from({ length: 40 }, (_, i) => `file-${id} header line ${i + 1}`).join('\n') + '\n'
  + (id === 3 ? 'match-in-file-3-only\n' : '')
  + Array.from({ length: id === 3 ? 39 : 40 }, (_, i) => `file-${id} tail line ${i + 1}`).join('\n');

// Generate 8 file contents
let c2Files = [];
for (let f = 1; f <= 8; f++) {
  c2Files.push({
    path: `case2/file${f}.txt`,
    content: c2Base(f),
  });
}

/** -- case 3: overlapping content ----------------------------------------- */
const c3AContent = `start overlap a
middle overlap a
overlap shared phrase line A
overlap shared phrase last A`;

const c3BContent = `start overlap b
middle overlap b
overlap shared phrase line B
overlap shared phrase last B`;

/** -- case 4: no-match ---------------------------------------------------- */
const c4Content = `alpha delta gamma epsilon
beta zeta eta theta
iota kappa lambda mu
nu xi omicron pi`;

/** -- case 5: out-of-bounds window ---------------------------------------- */
const c5Content = `line one before bounds
line two before bounds
line three before bounds
last line before bounds`;

/** -- case 6: read-limit boundary ----------------------------------------- */
const c6Content = `boundary start
mid line exact
limit edge case
boundary end`;

/** -- case 7: CRLF content ------------------------------------------------ */
// Using \r\n join provides CRLF endings per line
const c7Lines = [
  'CRLF header line',
  'search-this-line',
  'middle after crlf',
  'CRLF footer line',
];
const c7Content = c7Lines.join('\r\n');

/** -- case 8: Vietnamese + emoji ------------------------------------------ */
const c8Content =
`Việt Nam yêu dấu
Hà Nội✨ TP.HCM 🇻🇳
Xin chào thế giới
Động lực phát triển`;

/** -- case 9: very long line ----------------------------------------------- */
const c9SingleLine = 'X'.repeat(5000) + '|LONG-TOKEN-MARKER|';

/** -- case 10: access denied (relative path in workspace scope) ------------ */
const c10Path = './workspace-scope/spike/hybrid/protected/secret.dat';

/** -- case 11: file not found --------------------------------------------- */
const c11Path = 'nonexistent/path/does-not-exist.txt';

/* =========================================================================
 * makeCases() — export array of test case objects
 * ========================================================================= */
export function makeCases() {
  return [
    /* 1 ─ Simple match in two files */
    {
      id: 'simple-two-files',
      files: [
        { path: 'case1-alpha.txt', content: c1aContent },
        { path: 'case1-beta.txt', content: c1bContent },
      ],
       request: search('hello', ['case1-alpha.txt', 'case1-beta.txt']),
      expected: {
        status: 'ok',
        items: [
          { path: 'case1-alpha.txt', startLine: 2, endLine: 2, text: 'hello from alpha' },
          { path: 'case1-beta.txt', startLine: 3, endLine: 3, text: 'hello inside beta' },
        ],
        issues: [],
        truncated: false,
        coverage: { read: [{ path: 'case1-alpha.txt', offset: 1, limit: readLimit }, { path: 'case1-beta.txt', offset: 1, limit: readLimit }] },
      },
    },

    /* 2 ─ Eight files, many lines, few matches */
    {
      id: 'eight-files-many-lines',
      files: c2Files,
       request: search('match-in-file-3-only', c2Files.map(file => file.path)),
      expected: {
        status: 'ok',
        items: [
          { path: 'case2/file3.txt', startLine: 41, endLine: 41, text: 'match-in-file-3-only' },
        ],
        issues: [],
        truncated: false,
        coverage: { read: c2Files.map(f => ({ path: f.path, offset: 1, limit: readLimit })) },
      },
    },

    /* 3 ─ Overlapping content between two files */
    {
      id: 'overlapping-content',
      files: [
        { path: 'overlap-a.txt', content: c3AContent },
        { path: 'overlap-b.txt', content: c3BContent },
      ],
       request: search('overlap shared phrase', ['overlap-a.txt', 'overlap-b.txt'], 1),
      expected: {
        status: 'ok',
        items: [
           { path: 'overlap-a.txt', startLine: 2, endLine: 4, text: 'middle overlap a\noverlap shared phrase line A\noverlap shared phrase last A' },
           { path: 'overlap-b.txt', startLine: 2, endLine: 4, text: 'middle overlap b\noverlap shared phrase line B\noverlap shared phrase last B' },
        ],
        issues: [],
        truncated: false,
        coverage: {
          read: [
            { path: 'overlap-a.txt', offset: 1, limit: readLimit },
            { path: 'overlap-b.txt', offset: 1, limit: readLimit },
          ],
        },
      },
    },

    /* 4 ─ No-match across existing files */
    {
      id: 'no-match-query',
      files: [{ path: 'nomatch.txt', content: c4Content }],
       request: search('zzz-nonexistent', ['nomatch.txt']),
      expected: {
        status: 'ok',
        items: [],
        issues: [],
        truncated: false,
        coverage: { read: [{ path: 'nomatch.txt', offset: 1, limit: readLimit }] },
      },
    },

    /* 5 ─ Out-of-bounds window */
    {
      id: 'out-of-bounds-window',
      files: [{ path: 'bounds.txt', content: c5Content }],
       request: { operation: 'read_batch', files: [{ path: 'bounds.txt', offset: 100, limit: 5 }] },
      expected: {
        status: 'partial',
        items: [],
         issues: [{ code: 'offset_beyond_eof', fileIndex: 0 }],
        truncated: false,
        coverage: { read: [] },
      },
    },

    /* 6 ─ Read-limit boundary (exact fit) */
    {
      id: 'read-limit-boundary',
      files: [{ path: 'boundary.txt', content: c6Content }],
       request: { operation: 'read_batch', files: [{ path: 'boundary.txt', offset: 1, limit: 4 }] },
      expected: {
        status: 'ok',
        items: [
          { path: 'boundary.txt', startLine: 1, endLine: 1, text: 'boundary start' },
          { path: 'boundary.txt', startLine: 2, endLine: 2, text: 'mid line exact' },
          { path: 'boundary.txt', startLine: 3, endLine: 3, text: 'limit edge case' },
          { path: 'boundary.txt', startLine: 4, endLine: 4, text: 'boundary end' },
        ],
        issues: [],
        truncated: false,
        coverage: { read: [{ path: 'boundary.txt', offset: 1, limit: 4 }] },
      },
    },

    /* 7 ─ CRLF line endings */
    {
      id: 'crlf-line-endings',
      files: [{ path: 'crlf.txt', content: c7Content }],
       request: search('search-this-line', ['crlf.txt']),
      expected: {
        status: 'ok',
        items: [
          { path: 'crlf.txt', startLine: 2, endLine: 2, text: 'search-this-line' },
        ],
        issues: [],
        truncated: false,
        coverage: { read: [{ path: 'crlf.txt', offset: 1, limit: readLimit }] },
      },
    },

    /* 8 ─ Vietnamese diacritics + emoji */
    {
      id: 'vietnamese-and-emoji',
      files: [{ path: 'vn-text.txt', content: c8Content }],
       request: search('Xin chào', ['vn-text.txt'], 1),
      expected: {
        status: 'ok',
        items: [
           { path: 'vn-text.txt', startLine: 2, endLine: 4, text: 'Hà Nội✨ TP.HCM 🇻🇳\nXin chào thế giới\nĐộng lực phát triển' },
        ],
        issues: [],
        truncated: false,
        coverage: { read: [{ path: 'vn-text.txt', offset: 1, limit: readLimit }] },
      },
    },

    /* 9 ─ Very long single line */
    {
      id: 'long-line-single',
      files: [{ path: 'long-line.txt', content: c9SingleLine }],
       request: search('LONG-TOKEN-MARKER', ['long-line.txt']),
      expected: {
        status: 'ok',
        items: [
          { path: 'long-line.txt', startLine: 1, endLine: 1, text: c9SingleLine },
        ],
        issues: [],
         truncated: false,
        coverage: { read: [{ path: 'long-line.txt', offset: 1, limit: readLimit }] },
      },
    },

    /* 10 ─ Access denied */
    {
      id: 'access-denied',
      files: [{ path: c10Path, content: undefined }],
       request: { operation: 'read_batch', files: [{ path: c10Path, offset: 1, limit: 20 }] },
      expected: {
        status: 'blocked',
        items: [],
         issues: [{ code: 'access_denied', fileIndex: 0 }],
        truncated: false,
        coverage: { read: [] },
      },
    },

    /* 11 ─ File not found */
    {
      id: 'file-not-found',
      files: [{ path: c11Path, content: undefined }],
       request: { operation: 'read_batch', files: [{ path: c11Path, offset: 1, limit: 20 }] },
      expected: {
        status: 'blocked',
        items: [],
         issues: [{ code: 'file_not_found', fileIndex: 0 }],
        truncated: false,
        coverage: { read: [] },
      },
    },

    /* 12 ─ Query matches outside read window (lines 1–2 read; match is on line 3 → not returned) */
    {
      id: 'query-outside-window',
      files: [
         { path: 'windowed.txt', content: 'line one filler\nline two filler\nline three target match\nline four end' },
      ],
       request: { operation: 'search', query: 'target', files: [{ path: 'windowed.txt', offset: 1, limit: 2 }] },
      expected: {
        status: 'ok',
        items: [],
        issues: [],
        truncated: true,
        coverage: { read: [{ path: 'windowed.txt', offset: 1, limit: 2 }] },
      },
    },
  ];
}
