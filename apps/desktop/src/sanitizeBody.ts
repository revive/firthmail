import {
  isBlockedElement,
  isDroppedAttribute,
  isSafeUrl,
  sanitizeMailHtml,
  URL_ATTRIBUTES,
} from './sanitize';

/**
 * 邮件正文的 HTML，用之前先消毒。
 *
 * 单独放一个文件是因为它要用 DOM：`sanitize.ts` 里的判定规则要能被 node 测试
 * 直接 import，而这个函数只能在浏览器里跑。
 */
export function sanitizeMailBody(html: string): string {
  const doc = new DOMParser().parseFromString(
    `<div id="root">${sanitizeMailHtml(html)}</div>`,
    'text/html',
  );
  const root = doc.getElementById('root');
  if (!root) return '';
  removeUnsafe(root);
  return root.innerHTML;
}

/** 递归去掉不该留下的元素与属性。 */
function removeUnsafe(root: Element): void {
  for (const child of [...root.children]) {
    if (isBlockedElement(child.tagName)) {
      child.remove();
      continue;
    }
    for (const attribute of [...child.attributes]) {
      const name = attribute.name.toLowerCase();
      if (isDroppedAttribute(name)) {
        child.removeAttribute(attribute.name);
        continue;
      }
      if (URL_ATTRIBUTES.has(name) && !isSafeUrl(attribute.value)) {
        child.removeAttribute(attribute.name);
      }
    }
    removeUnsafe(child);
  }
}
