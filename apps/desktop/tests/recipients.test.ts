/**
 * 收件人列表的增删与显示，run with `node --test`（`pnpm test`）。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  addRecipient,
  formatRecipient,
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

test('an unquoted name with a comma is still one recipient', () => {
  assert.deepEqual(parseRecipients('Zhang, San <z@x.com>'), ['Zhang, San <z@x.com>']);
  assert.deepEqual(parseAddressList('Zhang, San <z@x.com>'), [
    { name: 'Zhang, San', email: 'z@x.com' },
  ]);
});

test('names with separators are quoted, and survive a round trip', () => {
  assert.equal(formatRecipient('张三', 'z@x.com'), '张三 <z@x.com>');
  assert.equal(formatRecipient('Zhang, San', 'z@x.com'), '"Zhang, San" <z@x.com>');
  assert.equal(formatRecipient(null, 'z@x.com'), 'z@x.com');
  for (const name of ['张三', 'Zhang, San', 'Li; Si']) {
    const text = formatRecipient(name, 'z@x.com');
    assert.deepEqual(parseAddressList(text), [{ name, email: 'z@x.com' }], text);
  }
});

test('address-book names stay one recipient each', () => {
  const entries: [string, string][] = [
    ['Kai Yuan', 'kai.yuan@example.com'],
    ['Yang Zhang', 'yang.zhang@example.org'],
    ['倪邦辉(Ni Banghui)', 'ni.banghui@example.com'],
    ['石井花', 'shijing.hua@example.com'],
  ];
  for (const [name, email] of entries) {
    const text = formatRecipient(name, email);
    assert.deepEqual(parseAddressList(text), [{ name, email }], text);
  }
  // 三个一起放进收件人栏
  const field = entries.map(([name, email]) => formatRecipient(name, email)).join(', ');
  assert.equal(parseAddressList(field).length, entries.length);
});

test('adding the same address with a name fills in the missing name', () => {
  // 回复时只填了地址；之后从地址簿再点这个人，气泡要变成带名字的
  assert.equal(addRecipient('kai@example.com', 'Kai Yuan <kai@example.com>'), 'Kai Yuan <kai@example.com>');
  // 原来就有名字，不会被只有地址的那条覆盖
  assert.equal(addRecipient('Kai Yuan <kai@example.com>', 'kai@example.com'), 'Kai Yuan <kai@example.com>');
  // 两条都有名字：保留原来的
  assert.equal(
    addRecipient('Kai Yuan <kai@example.com>', 'K. Yuan <kai@example.com>'),
    'Kai Yuan <kai@example.com>',
  );
  // 大小写不同的同一个地址也算同一个
  assert.equal(addRecipient('KAI@example.com', 'Kai Yuan <kai@example.com>'), 'Kai Yuan <kai@example.com>');
});

test('legacy split names are merged back with their address', () => {
  // 名字和 <地址> 之间被逗号分开的老数据
  assert.deepEqual(parseAddressList('石井花, <shijing.hua@example.com>'), [
    { name: '石井花', email: 'shijing.hua@example.com' },
  ]);
  // 名字里真的有逗号时（没加引号）也仍然是一条
  assert.deepEqual(parseAddressList('Kai, Yuan <k@x.com>'), [
    { name: 'Kai, Yuan', email: 'k@x.com' },
  ]);
});
