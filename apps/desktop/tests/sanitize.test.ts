/**
 * 正文消毒的判定规则，run with `node --test`（`pnpm test`）。
 *
 * sanitizeMailBody 本身要用 DOMParser（只在浏览器里有），这里测它的三条判定：
 * 哪些元素整个丢、哪些属性丢、哪些地址不许用。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isBlockedElement, isDroppedAttribute, isSafeUrl } from '../src/sanitize.ts';

test('scripts, frames and form controls are dropped whole', () => {
  for (const tag of ['script', 'iframe', 'object', 'embed', 'form', 'input', 'base', 'meta']) {
    assert.equal(isBlockedElement(tag), true, tag);
  }
  for (const tag of ['div', 'p', 'a', 'img', 'table', 'span']) {
    assert.equal(isBlockedElement(tag), false, tag);
  }
  // 大小写不敏感。
  assert.equal(isBlockedElement('ScRiPt'), true);
});

test('event handlers and script-ish attributes are dropped', () => {
  for (const name of ['onclick', 'ONERROR', 'onload', 'srcdoc', 'ping', 'nonce']) {
    assert.equal(isDroppedAttribute(name), true, name);
  }
  for (const name of ['href', 'src', 'title', 'class']) {
    assert.equal(isDroppedAttribute(name), false, name);
  }
});

test('only http(s), mailto and inline images are allowed', () => {
  for (const url of [
    'https://example.org/a?b=1',
    'http://example.org',
    'mailto:someone@example.org',
    'data:image/png;base64,AAAA',
    'relative/path',
    '',
  ]) {
    assert.equal(isSafeUrl(url), true, url);
  }
});

test('javascript, vbscript, file and html data urls are refused', () => {
  for (const url of [
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'vbscript:msgbox(1)',
    'file:///C:/Windows/system32/calc.exe',
    'data:text/html,<script>alert(1)</script>',
    // 用控制字符伪装协议。
    'java\tscript:alert(1)',
  ]) {
    assert.equal(isSafeUrl(url), false, JSON.stringify(url));
  }
});
