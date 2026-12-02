/**
 * 收件人列表的增删与显示，run with `node --test`（`pnpm test`）。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addRecipient,
  joinRecipients,
  moveRecipient,
  parseAddressList,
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

test('moving a chip leaves it in exactly one field', () => {
  const moved = moveRecipient(
    { to: 'a@x.com, b@y.com', cc: '', bcc: '' },
    'to',
    'cc',
    'a@x.com',
  );
  assert.equal(moved.to, 'b@y.com');
  assert.equal(moved.cc, 'a@x.com');
  assert.equal(moved.bcc, '');
});

test('moving matches by address, so a different display name still moves once', () => {
  const moved = moveRecipient({ to: '张三 <z@x.com>', cc: '', bcc: '' }, 'to', 'cc', 'z@x.com');
  assert.equal(moved.to, '');
  assert.equal(moved.cc, 'z@x.com');
});

test('moving into a field that already has the address does not duplicate it', () => {
  const moved = moveRecipient({ to: 'a@x.com', cc: 'A@X.COM', bcc: '' }, 'to', 'cc', 'a@x.com');
  assert.equal(moved.to, '');
  assert.equal(moved.cc, 'A@X.COM');
});

test('moving onto the same field changes nothing', () => {
  const values = { to: 'a@x.com', cc: '', bcc: '' };
  assert.deepEqual(moveRecipient(values, 'to', 'to', 'a@x.com'), values);
});

test('a field name is never treated as an address', () => {
  // 曾经的 bug：Composer 里参数名遮蔽了状态变量，把 "cc"/"bcc" 当成收件人加了进去。
  const values = { to: 'a@x.com', cc: '', bcc: '' };
  assert.deepEqual(moveRecipient(values, 'to', 'cc', 'cc'), values);
  assert.deepEqual(moveRecipient(values, 'to', 'cc', 'bcc'), values);
});

test('a chip with a display name parses into one recipient, not two', () => {
  assert.deepEqual(parseAddressList('张三 <z@x.com>'), [{ name: '张三', email: 'z@x.com' }]);
  assert.deepEqual(parseAddressList('"Zhang, San" <z@x.com>'), [
    { name: 'Zhang, San', email: 'z@x.com' },
  ]);
});

test('bare addresses and several entries parse, half-typed text is dropped', () => {
  assert.deepEqual(parseAddressList('a@x.com, 李四 <l@y.org>; half-typed'), [
    { name: null, email: 'a@x.com' },
    { name: '李四', email: 'l@y.org' },
  ]);
  assert.deepEqual(parseAddressList(''), []);
});
