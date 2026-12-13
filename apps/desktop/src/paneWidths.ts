/**
 * 三栏宽度：文件夹树 / 邮件列表可以拖动调整，阅读区吃掉剩下的宽度。
 *
 * 这里只放纯计算（夹取范围、序列化），拖动本身在 App 里用 pointer 事件做。
 */

export interface PaneWidths {
  /** 文件夹树的宽度（px）。 */
  tree: number;
  /** 邮件列表的宽度（px）。 */
  list: number;
}

export const TREE_MIN = 170;
export const TREE_MAX = 420;
export const LIST_MIN = 300;
export const LIST_MAX = 760;
/** 阅读区至少留这么宽，否则拖动时把列表再压一压。 */
export const READING_MIN = 420;
/** 两个拖动把手占掉的宽度。 */
export const SPLITTERS = 10;

const STORAGE_KEY = 'firthmail.pane-widths';

export const DEFAULT_PANE_WIDTHS: PaneWidths = { tree: 220, list: 380 };

/**
 * 把两个宽度夹到允许范围内。
 *
 * `available` 是整个窗口的宽度；不够时先压列表，列表也到下限就压树，
 * 保证阅读区不会被挤没。
 */
export function clampPaneWidths(tree: number, list: number, available: number): PaneWidths {
  let nextTree = Math.round(Math.min(Math.max(tree, TREE_MIN), TREE_MAX));
  let nextList = Math.round(Math.min(Math.max(list, LIST_MIN), LIST_MAX));
  const room = available - SPLITTERS - READING_MIN;
  if (nextTree + nextList > room) {
    nextList = Math.max(LIST_MIN, room - nextTree);
    if (nextTree + nextList > room) {
      nextTree = Math.max(TREE_MIN, room - nextList);
    }
  }
  return { tree: nextTree, list: nextList };
}

/** 从 localStorage 读回上次的宽度；读到什么都不合法就用默认值。 */
export function readPaneWidths(available: number, storage?: Storage): PaneWidths {
  const fallback = clampPaneWidths(DEFAULT_PANE_WIDTHS.tree, DEFAULT_PANE_WIDTHS.list, available);
  const store = storage ?? safeStorage();
  if (!store) return fallback;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PaneWidths>;
    if (typeof parsed.tree !== 'number' || typeof parsed.list !== 'number') return fallback;
    if (!Number.isFinite(parsed.tree) || !Number.isFinite(parsed.list)) return fallback;
    return clampPaneWidths(parsed.tree, parsed.list, available);
  } catch {
    return fallback;
  }
}

export function savePaneWidths(widths: PaneWidths, storage?: Storage): void {
  const store = storage ?? safeStorage();
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(widths));
  } catch {
    // 隐私模式/配额满了就别管了，宽度不是必须记住的东西。
  }
}

function safeStorage(): Storage | null {
  try {
    // 浏览器里是 window.localStorage；node 测试里没有，直接当没有存储。
    return (globalThis as { localStorage?: Storage }).localStorage ?? null;
  } catch {
    return null;
  }
}
