/**
 * 收件人列表的增删与显示，run with `node --test`（`pnpm test`）。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addRecipient,
  joinRecipients,
  parseRecipients,
  recipientEmail,
  recipientLabel,
  removeRecipient,
} from '../src/recipients.ts';

test('a comma or semicolon separated string parses into entries', () => {
  assert.deepEqual(parseRecipients('a@x.com, b@y.com;c@z.com ，d@w.com'), [
    'a@x.com',
    'b@y.com',
    'c@z.com',
    'd@w.com',
  ]);
  assert.deepEqual(parseRecipients('  '), []);
  assert.equal(joinRecipients(['a@x.com', 'b@y.com']), 'a@x.com, b@y.com');
});

test('a chip shows the name, falling back to the address', () => {
  assert.equal(recipientLabel('张三 <z@x.com>'), '张三');
  assert.equal(recipientLabel('"Zhang, San" <z@x.com>'), 'Zhang, San');
  assert.equal(recipientLabel('z@x.com'), 'z@x.com');
  assert.equal(recipientEmail('张三 <z@x.com>'), 'z@x.com');
  assert.equal(recipientEmail('z@x.com'), 'z@x.com');
});

test('removing one entry leaves the rest alone', () => {
  assert.equal(removeRecipient('a@x.com, b@y.com', 'a@x.com'), 'b@y.com');
  assert.equal(removeRecipient('a@x.com', 'a@x.com'), '');
});

test('adding is idempotent by address, keeping names', () => {
  assert.equal(addRecipient('a@x.com', 'b@y.com'), 'a@x.com, b@y.com');
  assert.equal(addRecipient('a@x.com', 'A@X.COM'), 'a@x.com');
  assert.equal(addRecipient('', '张三 <z@x.com>'), '张三 <z@x.com>');
});
