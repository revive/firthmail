import { invoke } from '@tauri-apps/api/core';
import type { EngineAccount, EngineFolder, EngineLabel, EngineMessage, EngineMessageDetail, EnginePage, PerformActionArgs, SenderIdentity } from './types';

/** Input shape of the engine's `AddPasswordAccountArgs` (camelCase JSON). */
export interface AddAccountInput {
  email: string;
  displayName?: string | null;
  username: string;
  password: string;
  mailProtocol: 'imap' | 'pop3';
  incomingHost: string;
  incomingPort: number;
  smtpHost: string;
  smtpPort: number;
  connection: {
    incomingSecurity: 'tls' | 'starttls' | 'none';
    smtpSecurity: 'tls' | 'starttls' | 'none';
  };
}

/** One folder a local-mail scan found. */
/** 系统文件选择框返回的一个文件（也是「最近文件」的一项）。 */
export interface PickedFile {
  path: string;
  name: string;
  size: number;
}

/** Windows 最近使用记录里的一项。 */
export interface RecentFile {
  name: string;
  path: string;
  folder: string;
  size: number;
  modified: number;
}

/** 地址簿条目：目前只有名字和地址，`extra` 留给以后的字段。 */
export interface AddressBookEntryOut {
  id: string;
  name: string;
  email: string;
  extra?: Record<string, unknown>;
}

export interface ScanFolderOut {
  index: number;
  name: string;
  kind: string;
  sizeBytes: number;
  selectable: boolean;
}

/** Input shape of the engine's `SaveDraftArgs` (camelCase JSON). */
export interface SaveDraftInput {
  draftId: number | null;
  accountId: number;
  from: { name: string | null; email: string } | null;
  to: { name: string | null; email: string }[];
  cc: { name: string | null; email: string }[];
  bcc: { name: string | null; email: string }[];
  subject: string;
  bodyText: string;
  bodyHtml: string | null;
  mode: 'reply' | 'forward' | 'new';
  inReplyToMessageId: number | null;
  inReplyToHeader: string | null;
  /** 附件：引擎会把文件复制进草稿的暂存目录。 */
  attachments: { filePath: string; filename: string; mimeType?: string | null }[];
  requestReadReceipt: boolean;
  importance: 'low' | 'normal' | 'high';
}

export interface FolderRoleChoiceOut {
  role: string;
  suggested: number | null;
  chosen: number | null;
}

export const api = {
  listAccounts: () => invoke<EngineAccount[]>('list_accounts'),
  /** 第一帧渲染完后显示主窗口（窗口在配置里默认隐藏）。 */
  showMainWindow: () => invoke('show_main_window'),
  /** 用系统默认程序打开 mailto/http(s) 链接（地址里的 mailto: 用）。 */
  openExternal: (url: string) => invoke('open_external', { url }),
  /** 本地地址簿（%APPDATA%\FirthMail\address-book.json）。 */
  addressBookList: () => invoke<AddressBookEntryOut[]>('address_book_list'),
  addressBookSave: (entry: AddressBookEntryOut) =>
    invoke<AddressBookEntryOut[]>('address_book_save', { entry }),
  addressBookRemove: (id: string) => invoke<AddressBookEntryOut[]>('address_book_remove', { id }),
  /** 写信时的附件：系统多选文件，返回路径 / 文件名 / 大小。 */
  pickFiles: () => invoke<PickedFile[]>('pick_files'),
  /** Windows 的「最近使用的文件」，写信附件的候选列表。 */
  recentFiles: (limit = 6) => invoke<RecentFile[]>('recent_files', { limit }),
  /** 发件身份：列出某账户的，以及设置收件人看到的名字（空串 = 只显示地址）。 */
  senderIdentities: (accountId: number) =>
    invoke<SenderIdentity[]>('list_sender_identities', { accountId }),
  setSenderName: (accountId: number, name: string) =>
    invoke<SenderIdentity>('set_sender_name', { accountId, name }),

  /** 标签：列出 / 新建或改名 / 删除。 */
  labels: () => invoke<EngineLabel[]>('list_labels'),
  saveLabel: (args: {
    id: number | null;
    name: string;
    color: string;
    accountId: number | null;
  }) => invoke<EngineLabel>('save_label', args),
  deleteLabel: (id: number) => invoke('delete_label', { id }),
  /** 给邮件加/去标签（走引擎的动作队列，本地立即生效）。 */
  setMessageLabel: (messageId: number, labelId: number, on: boolean) =>
    invoke('perform_action', {
      args: {
        kind: on ? 'add_label' : 'remove_label',
        target: { messages: [messageId] },
        params: { labelId },
      },
    }),
  /** 附件：选位置保存（返回保存到的路径，取消为 null）；或用默认程序打开。 */
  attachmentSaveAs: (attachmentId: number, fileName: string) =>
    invoke<string | null>('attachment_save_as', { attachmentId, fileName }),
  attachmentOpen: (attachmentId: number) =>
    invoke('attachment_open', { attachmentId }),
  addAccount: (args: AddAccountInput) => invoke<EngineAccount>('add_account', { args }),
  removeAccount: (accountId: number) => invoke('remove_account', { accountId }),
  /** The Microsoft OAuth application (client) ID saved for Outlook.com sign-in. */
  oauthClientId: () => invoke<string>('oauth_client_id'),
  setOauthClientId: (clientId: string) => invoke<void>('set_oauth_client_id', { clientId }),
  /** Opens the Microsoft sign-in page and resolves once the account is added. */
  startMicrosoftLogin: () => invoke<EngineAccount>('start_microsoft_login'),
  cancelOauth: () => invoke<void>('cancel_oauth'),
  listFolders: (accountId: number | null) => invoke<EngineFolder[]>('list_folders', { accountId }),
  /** 每个文件夹的未读数：[folderId, unread][]；没有未读的文件夹不在结果里。 */
  folderUnreadCounts: () => invoke<[number, number][]>('folder_unread_counts'),
  accountFolderRoles: (accountId: number) =>
    invoke<{ roles: FolderRoleChoiceOut[] }>('account_folder_roles', { accountId }),
  /** Mark every message in a folder read (locally now, on the server queued). */
  markFolderRead: (folderId: number, view: string) =>
    invoke<{ actionIds: number[] }>('mark_folder_read', { folderId, view }),
  listMessages: (folderId: number | null, view = 'all', limit = 100, cursor: { date: number; messageId: number } | null = null, accountId: number | null = null, labelId: number | null = null) =>
    invoke<EnginePage>('list_messages', { view, accountId, folderId, labelId, cursor, limit }),
  /** One view across several accounts (a mailbox split into IMAP + local import). */
  listMessagesMerged: (accountIds: number[], view = 'all', limit = 100, cursor: { date: number; messageId: number } | null = null) =>
    invoke<EnginePage>('list_messages_merged', { accountIds, view, cursor, limit }),
  getBody: (messageId: number) => invoke<EngineMessageDetail>('get_body', { messageId }),
  performAction: (args: PerformActionArgs) => invoke<{ actionIds: number[] }>('perform_action', { args }),
  emptyTrash: (accountId: number | null) => invoke('empty_trash', { accountId }),
  syncNow: () => invoke('sync_now'),
  scanImport: (root: string) => invoke<ScanFolderOut[]>('scan_import', { root }),
  /** Native folder picker; null when the user cancels. */
  pickFolder: () => invoke<string | null>('pick_folder'),
  /** Native file picker limited to .ost/.pst; null when the user cancels. */
  pickOutlookFile: () => invoke<string | null>('pick_outlook_file'),
  importLocalMail: (
    root: string,
    folders: number[],
    ownAddresses: string[],
    skipExisting = true,
  ) => invoke('import_local_mail', { root, folders, ownAddresses, skipExisting }),
  /** Convert an Outlook .ost/.pst with the bundled ost2eml, then import it. */
  importOutlookFile: (path: string, ownAddresses: string[] = []) =>
    invoke('import_outlook_file', { path, ownAddresses }),
  cancelImport: () => invoke('cancel_import'),
  saveDraft: (args: SaveDraftInput) => invoke<number>('save_draft', { args }),
  deleteDraft: (draftId: number) => invoke('delete_draft', { draftId }),
  getDraft: (draftId: number) => invoke<SaveDraftInput>('get_draft', { draftId }),
  queueSend: (draftId: number) =>
    invoke<{ actionId: number; draftId: number; dispatchAt: number }>('queue_send', { draftId }),
  searchMessages: (query: string, limit = 100) =>
    invoke<EngineMessage[]>('search_messages', { query, limit }),
  diag: () => invoke<number>('diag'),
};
