/** 巨型内联图片会让 WebView2 渲染器直接压死成白屏：引擎把邮件里的 CID
 * 图变成 data URI，单张可到 8 MB，一封邮件可带 32 张。实测量级：收件箱
 * 里有 18 MB 与 179 MB 的邮件。防线有两条：单张超过约 300 KB 换占位图；
 * 放行的内联图总量超过约 2 MB 后，后面的也全部换占位图。 */

/** 1x1 透明 GIF。 */
const PLACEHOLDER = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

const DATA_URI_SRC = /src="(data:([^;,"']+);base64,([A-Za-z0-9+/=]+))"/g;

/** 每张内联图最多放行的 base64 字符数（约 300 KB 解码后）。 */
const MAX_INLINE_BASE64 = 400 * 1024;
/** 一封正文放行的内联图总预算（约 2 MB 解码后）。 */
const MAX_TOTAL_BASE64 = 2.6 * 1024 * 1024;

export function sanitizeMailHtml(html: string): string {
  let spent = 0;
  return html.replace(DATA_URI_SRC, (match, _full: string, mime: string, b64: string) => {
    if (b64.length <= MAX_INLINE_BASE64 && spent + b64.length <= MAX_TOTAL_BASE64) {
      spent += b64.length;
      return match;
    }
    const kb = Math.round((b64.length * 3) / 4 / 1024);
    return `src="${PLACEHOLDER}" data-firthmail-skipped-image="${mime}" alt="[内联图片 ${kb} KB，为防卡顿已隐藏]" title="内联图片 ${kb} KB 已隐藏"`;
  });
}

/* ---------------- 正文消毒 ----------------
 *
 * 正文不再放进 sandbox iframe，而是渲染到 Shadow DOM（这样链接可以拦截、
 * 交给系统浏览器打开）。隔离要靠选择器和样式做，脚本防线则必须由这里负责：
 * 去掉脚本类元素、事件处理属性、以及 javascript: 之类的地址。
 */

/** 这些元素一律连内容一起丢掉。 */
const BLOCKED_ELEMENTS = new Set([
  'script',
  'iframe',
  'frame',
  'frameset',
  'noframes',
  'object',
  'embed',
  'applet',
  'base',
  'meta',
  'link',
  'form',
  'input',
  'textarea',
  'select',
  'option',
  'button',
]);

/** 这些属性一律去掉：事件处理器与"让浏览器自己跑起来"的入口。 */
const DROPPED_ATTRIBUTES = new Set([
  'srcdoc',
  'ping',
  'nonce',
  'integrity',
  'formaction',
  'xlink:actuate',
]);

/** 这些属性里是地址，必须过一遍协议检查。 */
export const URL_ATTRIBUTES = new Set([
  'href',
  'src',
  'xlink:href',
  'action',
  'background',
  'poster',
  'srcset',
]);

export function isBlockedElement(tagName: string): boolean {
  return BLOCKED_ELEMENTS.has(tagName.trim().toLowerCase());
}

export function isDroppedAttribute(name: string): boolean {
  const lower = name.trim().toLowerCase();
  return lower.startsWith('on') || DROPPED_ATTRIBUTES.has(lower);
}

/**
 * 允许的地址：http(s)、mailto、以及内联图片的 data:image。
 *
 * `javascript:`、`vbscript:`、`data:text/html`、`file:` 一律拒绝；地址里夹
 * 空白或控制字符（常用来绕过前缀检查）也拒绝。
 */
export function isSafeUrl(value: string): boolean {
  const url = value.trim();
  if (!url) return true;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(url)) return false;
  const lower = url.toLowerCase();
  if (lower.startsWith('http://') || lower.startsWith('https://')) return true;
  if (lower.startsWith('mailto:')) return true;
  if (lower.startsWith('data:image/')) return true;
  // 没有协议说明：相对地址在邮件里没有意义（也没有基准地址），放行即可。
  return !/^[a-z][a-z0-9+.-]*:/.test(lower);
}

/** 消毒后的正文 HTML；在浏览器里用 DOMParser 走一遍 DOM（见 sanitizeBody.ts）。 */

