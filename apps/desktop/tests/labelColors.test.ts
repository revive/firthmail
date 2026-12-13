/**
 * 标签调色板，run with `node --test`（`pnpm test`）。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { LABEL_COLORS, normalizeLabelColor } from '../src/labelColors.ts';

test('the palette has plenty of distinct colors', () => {
  assert.ok(LABEL_COLORS.length >= 20);
  assert.equal(new Set(LABEL_COLORS).size, LABEL_COLORS.length);
  for (const color of LABEL_COLORS) {
    assert.match(color, /^#[0-9a-f]{6}$/i);
  }
});

test('a bad color falls back, a good one is normalized', () => {
  assert.equal(normalizeLabelColor('#D13438'), '#d13438');
  assert.equal(normalizeLabelColor('red'), '#6b7280');
  assert.equal(normalizeLabelColor(null), '#6b7280');
  assert.equal(normalizeLabelColor('  #0078d4 '), '#0078d4');
});
