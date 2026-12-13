import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './MailToolbar';
import AddressChip from './AddressChip';
import MailBody from './MailBody';
import LabelMenu from './LabelMenu';
import { api } from '../api';
import type { EngineAddress, EngineLabel, EngineMessageDetail } from '../types';

/** 收件人那几行的行高，和 styles.css 里的 .meta-to 保持一致。 */
const RECIPIENT_LINE_HEIGHT = 18;

interface Props {
  /** The opened message's body, from the engine's cache or the server. */
  message: EngineMessageDetail | null;
  /** Selection id, so actions work before the body arrives. */
  selected: number | null;
  onReply: () => void;
  onReplyAll: () => void;
  onForward: () => void;
  onDelete: () => void;
  onArchive: () => void;
  /** 草稿的三个动作：发送、继续编辑、删除。 */
  onSendDraft?: () => void;
  onEditDraft?: () => void;
  onDeleteDraft?: () => void;
  onToggleRead: () => void;
  onContextMenu?: (event: MouseEvent) => void;
  /** 复制地址后回显一句（状态栏/吐司）。 */
  onCopied?: (text: string) => void;
  /** 点邮件地址时在应用里写新邮件。 */
  onComposeAddress?: (email: string) => void;
  /** 把地址加进地址簿。 */
  onAddToBook?: (address: EngineAddress) => void;
  /** 附件的保存结果/失败原因。 */
  onNotice?: (text: string) => void;
  /** 正文里选中文字后右键：弹出「复制」菜单。 */
  onTextMenu?: (x: number, y: number, selected: string) => void;
  /** 可选的自定义标签，以及这封邮件当前带的标签。 */
  labels?: EngineLabel[];
  labelIds?: number[];
  onToggleLabel?: (label: EngineLabel, on: boolean) => void;
  onCreateLabel?: (name: string, color: string) => Promise<EngineLabel | null>;
  /** 打开标签管理（改名 / 换色 / 删除）。 */
  onManageLabels?: () => void;
}

const initials = (m: EngineMessageDetail) =>
  (m.from.name ?? m.from.email ?? '?').slice(0, 1).toUpperCase();

export default function ReadingPane({
  message,
  selected,
  onReply,
  onReplyAll,
  onForward,
  onDelete,
  onArchive,
  onSendDraft,
  onEditDraft,
  onDeleteDraft,
  onToggleRead,
  onContextMenu,
  onCopied,
  onComposeAddress,
  onAddToBook,
  onNotice,
  onTextMenu,
  labels = [],
  labelIds = [],
  onToggleLabel,
  onCreateLabel,
  onManageLabels,
}: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [labelMenu, setLabelMenu] = useState(false);
  /** 正在取/存的附件 id（取附件可能要等服务器）。 */
  const [busyAttachment, setBusyAttachment] = useState<number | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  /**
   * 收件人/抄送很多时的折叠展开：默认一行，点一次多展开 4 行。
   *
   * 行高与 CSS 里的 line-height 用同一个常量；scrollHeight 是内容真实高度
   * （不受 max-height 影响），所以能算出总行数，也就知道还剩几行。
   * 展开状态按消息 id 记：换一封邮件自然回到一行，不用额外的重置逻辑。
   */
  const metaToRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState<{ messageId: number | null; rows: number }>({
    messageId: null,
    rows: 1,
  });
  const [recipientTotalRows, setRecipientTotalRows] = useState(1);
  const recipientRows =
    expanded.messageId === (message?.id ?? null) ? expanded.rows : 1;

  useLayoutEffect(() => {
    const element = metaToRef.current;
    if (!element) return;
    const total = Math.max(1, Math.round(element.scrollHeight / RECIPIENT_LINE_HEIGHT));
    setRecipientTotalRows(total);
  }, [message?.id, message?.to, message?.cc]);

  const showMoreRecipients = () =>
    setExpanded({
      messageId: message?.id ?? null,
      rows: Math.min(recipientTotalRows, recipientRows + 4),
    });

  const openAttachment = async (attachmentId: number) => {
    setBusyAttachment(attachmentId);
    try {
      await api.attachmentOpen(attachmentId);
    } catch (error) {
      onNotice?.(`打开附件失败：${String(error)}`);
    } finally {
      setBusyAttachment(null);
    }
  };

  const saveAttachment = async (attachmentId: number, fileName?: string | null) => {
    setBusyAttachment(attachmentId);
    try {
      const saved = await api.attachmentSaveAs(attachmentId, fileName ?? '');
      if (saved) onNotice?.(`附件已保存到 ${saved}`);
    } catch (error) {
      onNotice?.(`保存附件失败：${String(error)}`);
    } finally {
      setBusyAttachment(null);
    }
  };

  // 点空白处收起「⋯」菜单。
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [menuOpen]);

  if (!message) {
    return (
      <section className="reading-pane empty" aria-label="阅读窗格">
        <div className="reading-placeholder">{selected != null ? '正在载入邮件…' : '选择一封邮件进行阅读'}</div>
      </section>
    );
  }
  const date = new Date(message.date);
  return (
    <section
      className="reading-pane"
      aria-label="阅读窗格"
      onContextMenu={(event) => {
        if (!onContextMenu) return;
        event.preventDefault();
        onContextMenu(event.nativeEvent);
      }}
    >
      <div className="reading-header">
        <h1 className="reading-subject">{message.subject || '(无主题)'}</h1>
        <div className="reading-meta">
          <span className="avatar" aria-hidden="true">{initials(message)}</span>
          <div className="meta-text">
            <div className="meta-from">
              <AddressChip
                address={message.from}
                showEmail
                onCopied={onCopied}
                onOpen={onComposeAddress}
                onAddToBook={onAddToBook}
              />
            </div>
            <div className="meta-to-wrap">
              <div
                className="meta-to"
                ref={metaToRef}
                style={{ maxHeight: `${recipientRows * RECIPIENT_LINE_HEIGHT}px` }}
              >
                收件人：
                {message.to.map((to, index) => (
                  <span key={`to-${to.email}-${index}`}>
                    {index > 0 && '、'}
                    <AddressChip
                      address={to}
                      onCopied={onCopied}
                      onOpen={onComposeAddress}
                      onAddToBook={onAddToBook}
                    />
                  </span>
                ))}
                {message.cc.length > 0 && (
                  <>
                    ；抄送：
                    {message.cc.map((cc, index) => (
                      <span key={`cc-${cc.email}-${index}`}>
                        {index > 0 && '、'}
                        <AddressChip
                          address={cc}
                          onCopied={onCopied}
                          onOpen={onComposeAddress}
                          onAddToBook={onAddToBook}
                        />
                      </span>
                    ))}
                  </>
                )}
              </div>
              {recipientTotalRows > 1 &&
                (recipientRows >= recipientTotalRows ? (
                  <button
                    className="meta-more"
                    onClick={() => setExpanded({ messageId: message?.id ?? null, rows: 1 })}
                  >
                    收起
                  </button>
                ) : (
                  <button className="meta-more" onClick={showMoreRecipients}>
                    展开（还有 {recipientTotalRows - recipientRows} 行）
                  </button>
                ))}
            </div>
          </div>
          <div className="reading-side">
            <div className="reading-actions">
              {message.isDraft ? (
                <>
                  <button className="primary" onClick={onSendDraft} title="发送这封草稿">
                    发送
                  </button>
                  <button onClick={onEditDraft} title="继续编辑这封草稿">
                    编辑
                  </button>
                  <button className="danger" onClick={onDeleteDraft} title="删除这封草稿">
                    删除
                  </button>
                </>
              ) : (
                <>
              <button onClick={onReply} title="回复（Ctrl+R）">
                <Icon name="reply" />
                回复
              </button>
              <button onClick={onReplyAll} title="全部回复（Ctrl+Shift+R）">
                <Icon name="replyAll" />
                全部回复
              </button>
              <button onClick={onForward} title="转发（Ctrl+F）">
                <Icon name="forward" />
                转发
              </button>
              <div className="label-wrap">
                <button
                  onClick={() => setLabelMenu((open) => !open)}
                  title="标签"
                  aria-haspopup="menu"
                  aria-expanded={labelMenu}
                >
                  <Icon name="label" />
                  标签
                </button>
                {labelMenu && onCreateLabel && onToggleLabel && (
                  <LabelMenu
                    labels={labels}
                    selected={labelIds}
                    onToggle={(label, on) => onToggleLabel(label, on)}
                    onCreate={onCreateLabel}
                    onManage={() => onManageLabels?.()}
                    onClose={() => setLabelMenu(false)}
                  />
                )}
              </div>
              <div className="more-wrap" ref={menuRef}>
                <button
                  className="icon-only"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label="更多操作"
                  onClick={() => setMenuOpen((open) => !open)}
                >
                  <Icon name="more" />
                </button>
                {menuOpen && (
                  <div className="action-menu" role="menu">
                    <button
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onToggleRead();
                      }}
                    >
                      {message.isRead ? '标为未读' : '标为已读'}
                    </button>
                    <button
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onArchive();
                      }}
                    >
                      归档
                    </button>
                    <button
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onDelete();
                      }}
                    >
                      删除
                    </button>
                  </div>
                )}
              </div>
                </>
              )}
            </div>
            <div className="meta-date">
              {date.toLocaleString('zh-CN', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </div>
          </div>
        </div>
      </div>
      {message.attachments.filter((a) => !a.isInline).length > 0 && (
        <div className="attachments">
          {message.attachments
            .filter((a) => !a.isInline)
            .map((a) => (
              <span key={a.id} className="attachment-chip" title={a.filename ?? ''}>
                <button
                  className="attachment-open"
                  disabled={busyAttachment === a.id}
                  title="用默认程序打开"
                  onClick={() => void openAttachment(a.id)}
                >
                  📎 {a.filename ?? '附件'}
                  {a.size != null && <em>{Math.max(1, Math.round(a.size / 1024))} KB</em>}
                </button>
                <button
                  className="attachment-save"
                  disabled={busyAttachment === a.id}
                  title="下载（另存为）"
                  onClick={() => void saveAttachment(a.id, a.filename)}
                >
                  {busyAttachment === a.id ? '…' : '⬇'}
                </button>
              </span>
            ))}
        </div>
      )}
      {/*
        邮件正文渲染在 Shadow DOM 里（见 MailBody）：邮件自带的 CSS 出不来、
        脚本与事件属性在做消毒时去掉；链接不在这里打开，一律交给系统浏览器。
      */}
      <div className="reading-body-frame">
        <MailBody
          html={message.htmlBody ?? ''}
          text={message.textBody ?? null}
          onTextMenu={onTextMenu}
          onOpenLink={(href) => {
            void api
              .openExternal(href)
              .catch((error) => onNotice?.(`打开链接失败：${String(error)}`));
          }}
        />
      </div>
    </section>
  );
}
