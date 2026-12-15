import { useEffect, useState } from 'react';
import { api, type AddAccountInput } from '../api';
import type { EngineAccount } from '../types';

interface Props {
  onClose: () => void;
  onAdded: () => void;
  /** 改了某个账户的发件人名字后，刷新侧栏与账户列表。 */
  onAccountsChanged?: () => void;
}

const EMPTY: AddAccountInput = {
  email: '',
  displayName: null,
  username: '',
  password: '',
  mailProtocol: 'imap',
  incomingHost: '',
  incomingPort: 993,
  smtpHost: '',
  smtpPort: 465,
  connection: { incomingSecurity: 'tls', smtpSecurity: 'tls' },
};

/**
 * 添加账户。IMAP/POP3 走密码；Outlook.com / Microsoft 365 微软已关闭密码
 * 登录，只能走 OAuth：填一次 Azure 应用的客户端 ID，然后在浏览器里登录。
 */
export default function AccountSetup({ onClose, onAdded, onAccountsChanged }: Props) {
  const [form, setForm] = useState<AddAccountInput>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msClientId, setMsClientId] = useState('');
  const [oauthBusy, setOauthBusy] = useState(false);
  const [oauthNote, setOauthNote] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<EngineAccount[]>([]);
  /** 每个账户当前的发件人名字（键是账户 id）。 */
  const [names, setNames] = useState<Record<number, string>>({});
  const [namesNote, setNamesNote] = useState<string | null>(null);

  useEffect(() => {
    api
      .oauthClientId()
      .then(setMsClientId)
      .catch(() => {
        /* 读不到就留空，第一次登录前填上即可 */
      });
  }, []);

  // 已有账户 + 它们的发件人名字。
  useEffect(() => {
    void (async () => {
      try {
        const list = await api.listAccounts();
        setAccounts(list);
        const entries = await Promise.all(
          list.map(async (account) => {
            try {
              const identities = await api.senderIdentities(account.id);
              const primary = identities.find((identity) => identity.isPrimary) ?? identities[0];
              return [account.id, primary?.displayName ?? ''] as const;
            } catch {
              return [account.id, ''] as const;
            }
          }),
        );
        setNames(Object.fromEntries(entries));
      } catch {
        /* 读不到账户列表就没法改名字，不影响添加新账户 */
      }
    })();
  }, []);

  const saveName = async (accountId: number) => {
    setNamesNote(null);
    try {
      const identity = await api.setSenderName(accountId, (names[accountId] ?? '').trim());
      setNames((current) => ({ ...current, [accountId]: identity.displayName ?? '' }));
      onAccountsChanged?.();
    } catch (e) {
      setNamesNote(String(e));
    }
  };

  const set = <K extends keyof AddAccountInput>(key: K, value: AddAccountInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  /** 常见约定：用户名取邮箱 @ 之前的部分；服务器名常与邮箱域名相同。 */
  const fillDefaults = () =>
    setForm((f) => {
      const domain = f.email.split('@')[1] ?? '';
      return {
        ...f,
        username: f.email.split('@')[0] || f.username,
        incomingHost: f.incomingHost || (domain ? `imap.${domain}` : ''),
        smtpHost: f.smtpHost || (domain ? `smtp.${domain}` : ''),
      };
    });

  const saveMsClientId = async (): Promise<boolean> => {
    try {
      await api.setOauthClientId(msClientId.trim());
      return true;
    } catch (e) {
      setOauthNote(String(e));
      return false;
    }
  };

  const loginMicrosoft = async () => {
    setOauthNote(null);
    setOauthBusy(true);
    try {
      if (msClientId.trim()) {
        if (!(await saveMsClientId())) return;
      }
      setOauthNote('请在浏览器中完成 Microsoft 登录（最多 15 分钟）…');
      await api.startMicrosoftLogin();
      onAdded();
    } catch (e) {
      setOauthNote(String(e));
    } finally {
      setOauthBusy(false);
    }
  };

  const submit = async () => {
    setError(null);
    if (!form.email || !form.username || !form.password || !form.incomingHost) {
      setError('请填写邮箱、用户名、密码和收件服务器');
      return;
    }
    setBusy(true);
    try {
      await api.addAccount(form);
      onAdded();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal modal-setup">
        {accounts.length > 0 && (
          <section className="sender-names">
            <h2>发件人名字</h2>
            <p className="form-note">
              收件人在 From 里看到的名字（比如「Xun Chen」）；留空则只显示邮箱地址。改完离开输入框即保存。
            </p>
            {accounts.map((account) => (
              <label key={account.id} className="sender-name-row">
                <span className="sender-name-email" title={account.email}>
                  {account.email}
                </span>
                <input
                  value={names[account.id] ?? ''}
                  placeholder="例如：Xun Chen"
                  onChange={(event) =>
                    setNames((current) => ({ ...current, [account.id]: event.target.value }))
                  }
                  onBlur={() => void saveName(account.id)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void saveName(account.id);
                  }}
                />
              </label>
            ))}
            {namesNote && <div className="form-error">{namesNote}</div>}
          </section>
        )}
        <h1>添加邮箱账户</h1>
        <div className="form-row">
          <button className="link" onClick={fillDefaults}>按邮箱地址填默认值（imap./smtp. 域名，SSL 993/465）</button>
        </div>
        <div className="form-grid">
          <label className="span-2">
            邮箱地址
            <input value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="you@example.com" />
          </label>
          <label className="span-2">
            发件人名字
            <input
              value={form.displayName ?? ''}
              onChange={(e) => set('displayName', e.target.value || null)}
              placeholder="收件人看到的名字（可留空，只显示地址）"
            />
          </label>
          <label>
            用户名
            <input value={form.username} onChange={(e) => set('username', e.target.value)} placeholder="登录用户名（常为邮箱 @ 之前的部分）" />
          </label>
          <label>
            密码
            <input type="password" value={form.password} onChange={(e) => set('password', e.target.value)} />
          </label>
          <label>
            收件服务器 (IMAP)
            <input value={form.incomingHost} onChange={(e) => set('incomingHost', e.target.value)} />
          </label>
          <label>
            端口
            <input type="number" value={form.incomingPort} onChange={(e) => set('incomingPort', Number(e.target.value))} />
          </label>
          <label>
            发件服务器 (SMTP)
            <input value={form.smtpHost} onChange={(e) => set('smtpHost', e.target.value)} />
          </label>
          <label>
            端口
            <input type="number" value={form.smtpPort} onChange={(e) => set('smtpPort', Number(e.target.value))} />
          </label>
          <label>
            收件加密
            <select
              value={form.connection.incomingSecurity}
              onChange={(e) => set('connection', { ...form.connection, incomingSecurity: e.target.value as 'tls' | 'starttls' | 'none' })}
            >
              <option value="tls">SSL/TLS</option>
              <option value="starttls">STARTTLS</option>
            </select>
          </label>
          <label>
            发件加密
            <select
              value={form.connection.smtpSecurity}
              onChange={(e) => set('connection', { ...form.connection, smtpSecurity: e.target.value as 'tls' | 'starttls' | 'none' })}
            >
              <option value="tls">SSL/TLS</option>
              <option value="starttls">STARTTLS</option>
            </select>
          </label>
        </div>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button onClick={onClose}>取消</button>
          <button className="primary" disabled={busy} onClick={() => void submit()}>
            {busy ? '连接中…' : '添加并同步'}
          </button>
        </div>
        <p className="form-note">密码保存在 Windows 凭据管理器；数据存于 %APPDATA%\FirthMail。</p>

        <section className="oauth-section">
          <h2>Outlook.com / hotmail.com / Microsoft 365</h2>
          {!msClientId && (
            <p className="form-note">
              微软已停止这类邮箱的密码登录（IMAP 基本认证），登录走 OAuth：点下面的按钮会打开微软的
              授权页，密码不会经过本应用。OAuth 需要一个应用身份（客户端 ID），在 Azure
              门户「应用注册」里免费建一个（「移动和桌面应用程序」平台，重定向 URI 填
              <code> http://localhost</code>），把 Application (client) ID 填到这里，只需填一次。
            </p>
          )}
          {msClientId && (
            <p className="form-note">已保存客户端 ID，直接点「用 Microsoft 账户登录」即可；要换应用就在下面改。</p>
          )}
          <label className="oauth-id">
            <span>应用（客户端）ID</span>
            <input
              value={msClientId}
              onChange={(e) => setMsClientId(e.target.value)}
              placeholder="00000000-0000-0000-0000-000000000000"
              spellCheck={false}
            />
          </label>
          <div className="oauth-actions">
            <button onClick={() => void saveMsClientId()} disabled={oauthBusy}>
              仅保存 ID
            </button>
            {oauthBusy ? (
              <button onClick={() => void api.cancelOauth()}>取消登录</button>
            ) : (
              <button className="primary" onClick={() => void loginMicrosoft()}>
                用 Microsoft 账户登录
              </button>
            )}
          </div>
          {oauthNote && <div className="form-note oauth-note">{oauthNote}</div>}
        </section>
      </div>
    </div>
  );
}
