/**
 * 纯文本邮件的正文：转义 HTML 之后，把里面的网址、邮箱变成可点的链接。
 *
 * 只在"纯文本"这一路使用：HTML 邮件的正文交给浏览器解析，不在这里猜哪里是链接。
 */

/** 网址、www 开头、以及裸邮箱地址。 */
const LINK_PATTERN =
  /(https?:\/\/[^\s<>"'，。；：！？、）】」]+|www\.[^\s<>"'，。；：！？、）】」]+|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/gi;

/** 句尾常跟着这些字符，它们不属于链接本身。 */
const TRAILING = /[.,;:!?)\]}»"'。，；：！？）】」》]+$/;

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** 链接的地址：www 补 https，邮箱走 mailto。 */
export function hrefForLink(match: string): string {
  if (/^https?:\/\//i.test(match)) return match;
  if (/^www\./i.test(match)) return `https://${match}`;
  return `mailto:${match}`;
}

/** 纯文本 → 转义过的 HTML，网址和邮箱是 `<a>`。 */
export function linkifyPlainText(text: string): string {
  let out = '';
  let last = 0;
  for (const match of text.matchAll(LINK_PATTERN)) {
    const start = match.index ?? 0;
    let candidate = match[0];
    let tail = '';
    const trimmed = candidate.replace(TRAILING, '');
    if (trimmed.length !== candidate.length) {
      tail = candidate.slice(trimmed.length);
      candidate = trimmed;
    }
    out += escapeHtml(text.slice(last, start));
    const href = hrefForLink(candidate);
    out += `<a href="${escapeHtml(href)}">${escapeHtml(candidate)}</a>`;
    out += escapeHtml(tail);
    last = start + match[0].length;
  }
  out += escapeHtml(text.slice(last));
  return out;
}
