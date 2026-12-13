import { useEffect, useRef } from 'react';
import { sanitizeMailBody } from '../sanitizeBody';
import { linkifyPlainText } from '../textLinks';

interface Props {
  /** 邮件自带的 HTML（可为空）。 */
  html: string;
  /** 没有 HTML 时的纯文本正文。 */
  text: string | null;
  /** 正文里点了链接：交给外部（系统浏览器）打开。 */
  onOpenLink: (href: string) => void;
  /** 选中文字后右键：由外层弹出「复制」菜单。 */
  onTextMenu?: (x: number, y: number, selected: string) => void;
}

/** 正文的基础排版放进 Shadow DOM，邮件自带的 CSS 也就改不到应用本身。 */
const BASE_STYLE = `
  :host { display: block; user-select: text; }
  .body {
    font-family: 'Segoe UI', 'Microsoft YaHei UI', sans-serif;
    font-size: 14px;
    line-height: 1.65;
    color: #242424;
    overflow-wrap: anywhere;
    user-select: text;
  }
  .body img { max-width: 100%; height: auto; }
  .body table { max-width: 100%; }
  .body pre { white-space: pre-wrap; font: inherit; margin: 0; }
  .body a { color: #005a9e; }
`;

/**
 * 邮件正文。渲染在 Shadow DOM 里（邮件自带的 CSS 出不来），链接不在这里打开：
 * 点任何链接都拦下来交给 `onOpenLink`，由外层用系统默认浏览器打开。
 */
export default function MailBody({ html, text, onOpenLink, onTextMenu }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<ShadowRoot | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (!rootRef.current) {
      rootRef.current = host.attachShadow({ mode: 'open' });
    }
    const root = rootRef.current;
    // 纯文本邮件：转义后把网址/邮箱变成链接，正文仍然是可选中复制的。
    const content = html
      ? sanitizeMailBody(html)
      : `<pre>${linkifyPlainText(text ?? '')}</pre>`;
    root.innerHTML = `<style>${BASE_STYLE}</style><div class="body">${content}</div>`;
  }, [html, text]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onClick = (event: Event) => {
      const target = event.composedPath()[0];
      const anchor =
        target instanceof Element ? target.closest('a[href]') : null;
      if (!anchor) return;
      event.preventDefault();
      const href = anchor.getAttribute('href') ?? '';
      if (href) onOpenLink(href);
    };
    // 中键/辅助键也不要在正文里开页面。
    const onAuxClick = (event: Event) => {
      const target = event.composedPath()[0];
      const anchor = target instanceof Element ? target.closest('a[href]') : null;
      if (!anchor) return;
      event.preventDefault();
      const href = anchor.getAttribute('href') ?? '';
      if (href) onOpenLink(href);
    };
    root.addEventListener('click', onClick);
    root.addEventListener('auxclick', onAuxClick);
    // 选中文字时右键：弹「复制」而不是邮件菜单（事件会继续往上冒，
    // 所以这里要停住，否则外层还会再弹一个邮件菜单）。
    const onContextMenu = (event: Event) => {
      const selected = window.getSelection()?.toString() ?? '';
      if (!selected.trim()) return;
      const mouse = event as MouseEvent;
      event.preventDefault();
      event.stopPropagation();
      onTextMenu?.(mouse.clientX, mouse.clientY, selected);
    };
    root.addEventListener('contextmenu', onContextMenu);
    return () => {
      root.removeEventListener('click', onClick);
      root.removeEventListener('auxclick', onAuxClick);
      root.removeEventListener('contextmenu', onContextMenu);
    };
  }, [onOpenLink, onTextMenu]);

  return <div className="reading-body" ref={hostRef} />;
}
