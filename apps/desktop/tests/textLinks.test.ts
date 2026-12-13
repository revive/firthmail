/**
 * 纯文本正文里的链接识别，run with `node --test`（`pnpm test`）。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { linkifyPlainText } from '../src/textLinks.ts';

test('a url becomes an anchor with the same text', () => {
  assert.equal(
    linkifyPlainText('see https://example.org/a?b=1 now'),
    'see <a href="https://example.org/a?b=1">https://example.org/a?b=1</a> now',
  );
});

test('trailing punctuation stays outside the link', () => {
  assert.equal(
    linkifyPlainText('go to https://example.org/a.'),
    'go to <a href="https://example.org/a">https://example.org/a</a>.',
  );
  // 中文句号同理。
  assert.equal(
    linkifyPlainText('见 https://example.org/a。'),
    '见 <a href="https://example.org/a">https://example.org/a</a>。',
  );
});

test('www links get a scheme, addresses become mailto', () => {
  assert.equal(
    linkifyPlainText('www.example.org'),
    '<a href="https://www.example.org">www.example.org</a>',
  );
  assert.equal(
    linkifyPlainText('mail me@example.org'),
    'mail <a href="mailto:me@example.org">me@example.org</a>',
  );
});

test('html in plain text is escaped, never passed through', () => {
  assert.equal(
    linkifyPlainText('<script>alert(1)</script>'),
    '&lt;script&gt;alert(1)&lt;/script&gt;',
  );
  // javascript: 不是 http(s)/mailto，不会被做成链接。
  assert.equal(linkifyPlainText('javascript:alert(1)'), 'javascript:alert(1)');
});

test('several links and plain text in between all survive', () => {
  assert.equal(
    linkifyPlainText('a https://x.org b me@x.org'),
    'a <a href="https://x.org">https://x.org</a> b <a href="mailto:me@x.org">me@x.org</a>',
  );
});
