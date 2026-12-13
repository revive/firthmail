/**
 * 三栏宽度的夹取与持久化，run with `node --test`（`pnpm test`）。
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DEFAULT_PANE_WIDTHS,
  LIST_MAX,
  LIST_MIN,
  READING_MIN,
  TREE_MAX,
  TREE_MIN,
  clampPaneWidths,
  readPaneWidths,
  savePaneWidths,
} from '../src/paneWidths.ts';

test('widths stay inside their own min and max', () => {
  assert.deepEqual(clampPaneWidths(10, 10, 2000), { tree: TREE_MIN, list: LIST_MIN });
  assert.deepEqual(clampPaneWidths(5000, 5000, 4000), { tree: TREE_MAX, list: LIST_MAX });
  assert.deepEqual(clampPaneWidths(260, 420, 2000), { tree: 260, list: 420 });
});

test('a narrow window squeezes the list first, and the tree only if it must', () => {
  const squeezed = clampPaneWidths(220, 700, 220 + 700 + 10 + 200);
  assert.equal(squeezed.tree, 220);
  assert.ok(squeezed.list < 700);
  assert.ok(squeezed.tree + squeezed.list <= 220 + 700 + 10 + 200 - 10 - READING_MIN + 1);

  const tiny = clampPaneWidths(400, 700, 900);
  assert.ok(tiny.tree <= 400);
  assert.ok(tiny.tree >= TREE_MIN);
});

/** 内存版 Storage，测试里替代 localStorage。 */
class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length(): number {
    return this.data.size;
  }
  clear(): void {
    this.data.clear();
  }
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.data.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

test('widths survive a round trip, and bad data falls back to the defaults', () => {
  const storage = new MemoryStorage();
  savePaneWidths({ tree: 260, list: 480 }, storage);
  assert.deepEqual(readPaneWidths(2000, storage), { tree: 260, list: 480 });

  storage.setItem('firthmail.pane-widths', '{"tree":"wide","list":1}');
  assert.deepEqual(readPaneWidths(2000, storage), DEFAULT_PANE_WIDTHS);

  storage.setItem('firthmail.pane-widths', 'not json');
  assert.deepEqual(readPaneWidths(2000, storage), DEFAULT_PANE_WIDTHS);

  // 存的值超过窗口上限时按窗口夹回来
  storage.setItem('firthmail.pane-widths', '{"tree":400,"list":760}');
  const clamped = readPaneWidths(1000, storage);
  assert.ok(clamped.tree + clamped.list + 10 + READING_MIN <= 1000);
});
