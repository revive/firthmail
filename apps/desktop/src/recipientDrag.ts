import type { RecipientFieldId } from './recipients';

/** 拖拽结束时把一条地址从 `from` 挪到 `to`。 */
export type RecipientTransfer = (
  text: string,
  from: RecipientFieldId,
  to: RecipientFieldId,
) => void;

let abort: (() => void) | null = null;

/**
 * 按住气泡开始跟手拖动。
 *
 * 不用 HTML5 拖放：那套的 dropEffect 在不同 WebView 里判定不一致（表现为光标
 * 一直是"禁止"，放不下）。这里用 pointer 事件自己算：移动超过几像素才算拖动，
 * 用 elementFromPoint 找到指针下的收件人字段并高亮，松开时移动这一条。
 */
export function startRecipientDrag(
  event: React.PointerEvent,
  text: string,
  from: RecipientFieldId,
  onTransfer: RecipientTransfer,
): void {
  if (event.button !== 0) return;
  event.preventDefault();

  const startX = event.clientX;
  const startY = event.clientY;
  let dragging = false;
  let hovered: HTMLElement | null = null;
  const previousCursor = document.body.style.cursor;

  const fieldAt = (x: number, y: number): HTMLElement | null => {
    const element = document.elementFromPoint(x, y);
    return (element?.closest('.recipient-field') as HTMLElement | null) ?? null;
  };

  const highlight = (target: HTMLElement | null) => {
    if (hovered === target) return;
    hovered?.classList.remove('drag-over');
    hovered = target;
    if (target && target.dataset.field !== from) {
      target.classList.add('drag-over');
    }
  };

  const onMove = (moveEvent: PointerEvent) => {
    if (!dragging) {
      if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < 5) return;
      dragging = true;
      document.body.style.cursor = 'grabbing';
    }
    highlight(fieldAt(moveEvent.clientX, moveEvent.clientY));
  };

  const finish = (upEvent: PointerEvent) => {
    const wasDragging = dragging;
    const target = fieldAt(upEvent.clientX, upEvent.clientY);
    stop();
    if (!wasDragging) return;
    document.body.style.cursor = previousCursor;
    const to = target?.dataset.field as RecipientFieldId | undefined;
    if (to && to !== from) onTransfer(text, from, to);
  };

  const cancel = () => {
    const wasDragging = dragging;
    stop();
    if (wasDragging) document.body.style.cursor = previousCursor;
  };

  function stop() {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', finish);
    window.removeEventListener('pointercancel', cancel);
    hovered?.classList.remove('drag-over');
    hovered = null;
    abort = null;
  }

  abort?.();
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', finish);
  window.addEventListener('pointercancel', cancel);
  abort = cancel;
}
