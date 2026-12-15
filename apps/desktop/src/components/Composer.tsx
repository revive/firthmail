import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type RecentFile, type SaveDraftInput } from '../api';
import RecipientInput from './RecipientInput';
import { formatRecipient, moveRecipient, parseAddressList, type RecipientFieldId } from '../recipients';
import type { Contact } from '../addressBook';
import type { EngineMessageDetail } from '../types';

/** 停止输入多久之后保存草稿。 */
const AUTOSAVE_DELAY = 3000;

/** 写信时挂在邮件上的一个附件。 */
interface ComposerAttachment {
  filePath: string;
  filename: string;
  /** 0 表示未知（比如从草稿里恢复出来的）。 */
  size: number;
}

/** 人类可读的文件大小。 */
function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** 回形针图标。 */
function PaperclipIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10.8 4.6 5.9 9.5a1.7 1.7 0 0 0 2.4 2.4l5-5a3.2 3.2 0 0 0-4.5-4.5l-5 5a4.7 4.7 0 0 0 6.6 6.6l4.2-4.2" />
    </svg>
  );
}

export type ComposeMode = 'reply' | 'forward' | 'new';

/** Where a reply starts: the sender, or everyone the original reached. */
function initialTo(
  mode: ComposeMode,
  original: EngineMessageDetail | null,
  prefilled?: string,
): string {
  if (mode === 'new') return prefilled?.trim() ?? '';
  if (mode !== 'reply' || !original?.from.email) return '';
  // 回复也带上对方的名字：只写地址会让收件人那边看不到名字。
  return formatRecipient(original.from.name ?? null, original.from.email);
}

function initialCc(
  mode: ComposeMode,
  replyAll: boolean,
  original: EngineMessageDetail | null,
  ownAddress: string | null,
): string {
  if (mode !== 'reply' || !replyAll || !original) return '';
  const skip = new Set(
    [original.from.email, ownAddress ?? ''].map((address) => address.toLowerCase()).filter(Boolean),
  );
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of [...original.to, ...original.cc]) {
    const email = (entry.email ?? '').trim();
    const key = email.toLowerCase();
    if (!email || skip.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push(formatRecipient(entry.name ?? null, email));
  }
  return out.join(', ');
}

function quotes(original: EngineMessageDetail | null): string {
  if (!original) return '';
  const from = original.from.name ?? original.from.email ?? '(无名发件人)';
  const when = new Date(original.date).toLocaleString('zh-CN');
  const lines = (original.textBody ?? '')
    .split(/\r?\n/)
    .map((line) => (line ? `> ${line}` : '>'));
  return `\n\n在 ${when}，${from} 写道：\n${lines.join('\n')}`;
}

const subjectOf = (mode: ComposeMode, original: EngineMessageDetail | null): string => {
  if (!original) return '';
  const prefix = mode === 'forward' ? 'FW: ' : 'RE: ';
  return original.subject.startsWith(prefix) ? original.subject : prefix + original.subject;
};

interface FormProps {
  mode: ComposeMode;
  /** Reply to everyone the original reached, not just its sender. */
  replyAll?: boolean;
  original: EngineMessageDetail | null;
  accountId: number | null;
  /** This account's own address, left out of a reply-all. */
  ownAddress?: string | null;
  /** 新邮件的初始收件人（点邮件地址时带上）。 */
  initialToAddress?: string;
  /** 地址簿，用来给收件人补全。 */
  contacts?: Contact[];
  /** 继续编辑已有草稿：用它的内容预填，保存时更新同一条。 */
  draft?: SaveDraftInput | null;
  onDiscard: () => void;
  onSent: (text: string) => void;
  /** Inline replies can pop out into their own window; absent when already one. */
  onPopOut?: () => void;
}

/**
 * 回复 / 全部回复 / 转发 / 新邮件。保存为引擎草稿后进入发送队列
 * （带撤销延迟）。内嵌在阅读窗格里时由 [`ComposeForm`] 直接渲染，
 * 「弹出」切到独立窗口。
 */
export function ComposeForm({
  mode,
  replyAll = false,
  original,
  accountId,
  ownAddress = null,
  initialToAddress,
  contacts = [],
  draft = null,
  onDiscard,
  onSent,
  onPopOut,
}: FormProps) {
  /** `名字 <地址>` 形式，和输入框里的写法一致。 */
  const asRecipients = (list: { name: string | null; email: string }[]) =>
    list.map((entry) => formatRecipient(entry.name, entry.email)).join(', ');
  const [to, setTo] = useState(() =>
    draft ? asRecipients(draft.to) : initialTo(mode, original, initialToAddress),
  );
  const [cc, setCc] = useState(() =>
    draft ? asRecipients(draft.cc) : initialCc(mode, replyAll, original, ownAddress),
  );
  const [bcc, setBcc] = useState(() => (draft ? asRecipients(draft.bcc) : ''));
  /**
   * 把一条地址从一个收件人字段挪到另一个（拖拽用）。
   *
   * 参数不能叫 `to`：那会遮蔽同名的状态变量，`{ to, cc, bcc }` 里的 `to`
   * 就变成字段名（"cc"/"bcc"），结果把字段名当成收件人加进了收件人栏。
   */
  const transfer = (text: string, from: RecipientFieldId, target: RecipientFieldId) => {
    const next = moveRecipient({ to, cc, bcc }, from, target, text);
    setTo(next.to);
    setCc(next.cc);
    setBcc(next.bcc);
  };
  const [subject, setSubject] = useState(() => draft?.subject ?? subjectOf(mode, original));
  const [body, setBody] = useState(() => draft?.bodyText ?? quotes(original));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /**
   * 附件。
   *
   * 只记路径、文件名和大小；真正的复制由引擎在保存草稿时做（复制进暂存目录），
   * 所以写信过程中改原文件不会影响已加入的附件内容。
   */
  const [attachments, setAttachments] = useState<ComposerAttachment[]>(() =>
    (draft?.attachments ?? []).map((file) => ({
      filePath: file.filePath,
      filename: file.filename,
      size: 0,
    })),
  );
  const [attachMenu, setAttachMenu] = useState(false);
  /** 最近文件是懒加载的：第一次点回形针才去读。 */
  const [recent, setRecent] = useState<RecentFile[] | null>(null);

  const addAttachments = (files: { path?: string; name?: string; size?: number; filePath?: string; filename?: string }[]) => {
    setAttachments((current) => {
      const known = new Set(current.map((file) => file.filePath.toLowerCase()));
      const added = files
        .map((file) => ({
          filePath: file.path ?? file.filePath ?? '',
          filename: file.name ?? file.filename ?? '',
          size: file.size ?? 0,
        }))
        .filter((file) => file.filePath && !known.has(file.filePath.toLowerCase()));
      return added.length > 0 ? [...current, ...added] : current;
    });
    markDirty();
    setAttachMenu(false);
  };

  const removeAttachment = (filePath: string) => {
    setAttachments((current) => current.filter((file) => file.filePath !== filePath));
    markDirty();
  };

  const openAttachMenu = async () => {
    const next = !attachMenu;
    setAttachMenu(next);
    if (next && recent == null) {
      try {
        setRecent(await api.recentFiles(6));
      } catch {
        setRecent([]);
      }
    }
  };

  const browseFiles = async () => {
    try {
      const picked = await api.pickFiles();
      if (picked.length > 0) addAttachments(picked);
      else setAttachMenu(false);
    } catch (e) {
      setError(String(e));
    }
  };

  /**
   * 草稿自动保存。
   *
   * 只在"用户真的改过东西"之后才开始：点开回复马上又关掉（误点）不该留下草稿。
   * 改动后安静 AUTOSAVE_DELAY 毫秒才写一次，连续输入只会写最后一次；
   * 保存的是同一个草稿（id 存在 ref 里），所以不会在 Drafts 里堆一串副本。
   * 发送时引擎会把这份草稿转换成已发送邮件并删掉草稿记录，无需再手动清理；
   * 主动放弃时才调用 delete_draft。
   */
  // 编辑已有草稿时，之后每次保存都更新这一条，而不是再建一份。
  // id 放在 ref 里：自动保存和发送是异步的，state 可能还没刷新，
  // 拿旧值去保存会多建一份草稿。
  const draftIdRef = useRef<number | null>(draft?.draftId ?? null);
  const rememberDraftId = (id: number) => {
    draftIdRef.current = id;
  };
  /**
   * 所有草稿写入都排在这一条链上。自动保存和发送前的保存如果各自并发，
   * 先发的旧内容可能后落库，发出邮件就会是旧版本。
   */
  const saveChainRef = useRef<Promise<number>>(Promise.resolve(0));
  const enqueueSave = (args: SaveDraftInput) => {
    const next = saveChainRef.current.then(
      () => api.saveDraft(args),
      () => api.saveDraft(args),
    );
    saveChainRef.current = next;
    return next;
  };
  const dirtyRef = useRef(false);
  /** 已经发送或放弃：之后不再自动保存。 */
  const closedRef = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const markDirty = () => {
    if (closedRef.current) return;
    dirtyRef.current = true;
    setDirty(true);
  };

  const title = draft
    ? '草稿'
    : mode === 'reply'
      ? replyAll
        ? '全部回复'
        : '回复'
      : mode === 'forward'
        ? '转发'
        : '新邮件';
  const inline = onPopOut != null;

  /** 收件人字段 → 发送用的地址；名字 <地址> 是一条，不能按空白拆开。 */
  const addresses = (value: string) => parseAddressList(value);

  /** 当前编辑内容的草稿参数（自动保存与发送共用）。 */
  const draftArgs = useCallback(
    (): SaveDraftInput => ({
      draftId: draftIdRef.current,
      accountId: accountId ?? 0,
      from: null,
      to: addresses(to),
      cc: addresses(cc),
      bcc: addresses(bcc),
      subject: subject.trim(),
      bodyText: body,
      bodyHtml: null,
      mode,
      inReplyToMessageId: mode !== 'new' && original ? original.id : null,
      inReplyToHeader: null,
      attachments: attachments.map((file) => ({
        filePath: file.filePath,
        filename: file.filename,
        mimeType: null,
      })),
      requestReadReceipt: false,
      importance: 'normal',
    }),
    [accountId, to, cc, bcc, subject, body, mode, original, attachments],
  );

  /** 上一次成功保存时的内容，用来避免同样的内容重复保存。 */
  const savedSnapshotRef = useRef('');

  const persist = useCallback(async () => {
    if (closedRef.current || accountId == null) return;
    try {
      const args = draftArgs();
      const snapshot = JSON.stringify(args);
      const id = await enqueueSave(args);
      savedSnapshotRef.current = snapshot;
      rememberDraftId(id);
      setSavedAt(Date.now());
      setSaveError(null);
    } catch (e) {
      setSaveError(String(e));
    }
  }, [accountId, draftArgs]);

  // 连续输入时不断重置计时器，安静下来才写一次；内容没变就不写。
  useEffect(() => {
    if (!dirty || closedRef.current) return;
    if (JSON.stringify(draftArgs()) === savedSnapshotRef.current) return;
    const timer = window.setTimeout(() => {
      void persist();
    }, AUTOSAVE_DELAY);
    return () => window.clearTimeout(timer);
  }, [dirty, persist, draftArgs]);

  const discard = async () => {
    closedRef.current = true;
    // 有在途的自动保存就先让它落库，再把草稿删掉，别删完又被写回来。
    await saveChainRef.current.catch(() => {});
    const id = draftIdRef.current;
    if (id != null) {
      // 已经不存在（比如在别处删掉了）也无所谓。
      await api.deleteDraft(id).catch(() => {});
    }
    onDiscard();
  };

  const send = async () => {
    setError(null);
    if (accountId == null) {
      setError('没有可发件的账户');
      return;
    }
    const recipients = addresses(to);
    if (recipients.length === 0) {
      setError('请至少填写一个收件人');
      return;
    }
    closedRef.current = true;
    setBusy(true);
    try {
      // 先等在途的自动保存排完，再用当前内容写一次，最后才交给发送队列；
      // 否则刚改完就点发送，可能发出的是上一次自动保存的旧内容。
      await saveChainRef.current.catch(() => {});
      const savedId = await enqueueSave(draftArgs());
      rememberDraftId(savedId);
      await api.queueSend(savedId);
      onSent('邮件已进入发送队列（状态栏可看进度，引擎带撤销延迟）');
    } catch (e) {
      closedRef.current = false;
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const content = (
    <>
      <div className="composer-head">
        <button className="primary" disabled={busy} onClick={() => void send()}>
          {busy ? '发送中…' : '发送'}
        </button>
        <span className="attach-wrap">
          <button
            className="attach-button"
            onClick={() => void openAttachMenu()}
            title="添加附件（最近文件 / 浏览）"
            aria-haspopup="menu"
            aria-expanded={attachMenu}
          >
            <PaperclipIcon />
          </button>
          {attachMenu && (
            <div className="attach-menu" role="menu">
              <div className="attach-menu-title">最近文件</div>
              {recent == null && <div className="attach-empty">正在读取…</div>}
              {recent != null && recent.length === 0 && (
                <div className="attach-empty">没有最近使用的文件</div>
              )}
              {recent?.map((file) => (
                <button
                  key={file.path}
                  className="attach-recent"
                  role="menuitem"
                  title={file.path}
                  onClick={() => addAttachments([file])}
                >
                  <span className="attach-recent-name">{file.name}</span>
                  <span className="attach-recent-meta">
                    {file.folder} · {formatSize(file.size)}
                  </span>
                </button>
              ))}
              <button
                className="attach-browse"
                role="menuitem"
                onClick={() => void browseFiles()}
              >
                浏览…
              </button>
            </div>
          )}
        </span>
        <span className="composer-title">{title}</span>
        <span className="composer-status">
          {saveError
            ? `草稿保存失败：${saveError}`
            : savedAt
              ? `草稿已保存 ${new Date(savedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`
              : dirty
                ? '正在保存草稿…'
                : ''}
        </span>
        <span className="toolbar-spacer" />
        {inline && (
          <button className="link" onClick={onPopOut} title="在独立窗口中撰写">
            弹出
          </button>
        )}
        <button className="link" onClick={() => void discard()} disabled={busy}>
          放弃
        </button>
      </div>
      <div className="composer-fields">
        <div className="compose-row">
          <span>收件人</span>
          <RecipientInput
            value={to}
            onChange={(next) => {
              setTo(next);
              markDirty();
            }}
            contacts={contacts}
            field="to"
            onTransfer={transfer}
            placeholder="a@x.com, b@y.com"
            autoFocus
          />
        </div>
        <div className="compose-row">
          <span>抄送</span>
          <RecipientInput
            value={cc}
            onChange={(next) => {
              setCc(next);
              markDirty();
            }}
            contacts={contacts}
            field="cc"
            onTransfer={transfer}
          />
        </div>
        <div className="compose-row">
          <span>密件抄送</span>
          <RecipientInput
            value={bcc}
            onChange={(next) => {
              setBcc(next);
              markDirty();
            }}
            contacts={contacts}
            field="bcc"
            onTransfer={transfer}
          />
        </div>
        <label>
          <span>主题</span>
          <input
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value);
              markDirty();
            }}
          />
        </label>
      </div>
      {attachments.length > 0 && (
        <div className="composer-attachments">
          {attachments.map((file) => (
            <span key={file.filePath} className="composer-attachment" title={file.filePath}>
              <span className="composer-attachment-name">{file.filename}</span>
              {file.size > 0 && <span className="composer-attachment-size">{formatSize(file.size)}</span>}
              <button
                type="button"
                className="composer-attachment-remove"
                title="移除附件"
                aria-label="移除附件"
                onClick={() => removeAttachment(file.filePath)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      {error && <div className="form-error">{error}</div>}
      <textarea
        className="composer-body"
        value={body}
        onChange={(e) => {
          setBody(e.target.value);
          markDirty();
        }}
        spellCheck={false}
      />
    </>
  );

  /** 点到写信窗口外面（失焦）就立刻补存一次，不必等计时器。 */
  const flushOnBlur = () => {
    if (!dirtyRef.current || closedRef.current || busy) return;
    if (JSON.stringify(draftArgs()) === savedSnapshotRef.current) return;
    void persist();
  };

  if (inline) {
    return (
      <section className="composer-inline" aria-label={title} onBlur={flushOnBlur}>
        {content}
      </section>
    );
  }
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal modal-compose" onBlur={flushOnBlur}>
        {content}
      </div>
    </div>
  );
}
