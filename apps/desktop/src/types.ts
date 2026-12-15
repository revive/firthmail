/** Shapes of the flectar-mail-core models as they cross the Tauri bridge
 * (the engine serializes with camelCase names). */

export interface EngineAddress {
  name?: string | null;
  /** The engine's `Address` serializes its address field as `email`. */
  email: string;
}

export interface EngineAccount {
  id: number;
  email: string;
  displayName?: string | null;
  name?: string | null;
  syncState: string;
  syncError?: string | null;
}

export interface EngineFolder {
  id: number;
  accountId: number;
  parentId?: number | null;
  displayName: string;
  path: string;
  role?: string | null;
  selectable: boolean;
}

export interface EngineMessage {
  id: number;
  threadId: number;
  accountId: number;
  subject: string;
  snippet: string;
  from: EngineAddress;
  to: EngineAddress[];
  /** epoch ms */
  date: number;
  isRead: boolean;
  isStarred: boolean;
  isDraft: boolean;
  isOutgoing: boolean;
  hasAttachments: boolean;
  /** 已经有本账户发出的回复引用了这封邮件（列表里用紫色箭头标出）。 */
  hasReplied: boolean;
  /** 邮件上的标签 id（颜色由 labels 列表查）。 */
  labels: number[];
}

/** 引擎里的一个标签（预置的自动标签 + 用户自定义）。 */
export interface EngineLabel {
  id: number;
  name: string;
  /** #rrggbb */
  color: string;
  keyword: string;
  position: number;
  ownerAccountId: number | null;
  /** 引擎自动打上的标签（重要/其它这类），不能手工增删。 */
  isAuto: boolean;
}

/** 一个发件身份：From 头里的名字和地址。 */
export interface SenderIdentity {
  accountId: number;
  email: string;
  displayName: string | null;
  replyToEmail: string | null;
  isPrimary: boolean;
  isProviderDefault: boolean;
  verificationStatus: string;
  lastSyncedAt: number;
  source: string;
  deliveryStatus: string;
  deliveryError: string | null;
  bcc: { name: string | null; email: string }[];
}

export interface EnginePage {
  messages: EngineMessage[];
  nextCursor?: { date: number; messageId: number } | null;
}

export interface EngineAttachment {
  id: number;
  filename?: string | null;
  mimeType?: string | null;
  size?: number | null;
  isInline: boolean;
}

export interface EngineMessageDetail {
  id: number;
  accountId: number;
  subject: string;
  from: EngineAddress;
  to: EngineAddress[];
  cc: EngineAddress[];
  /** epoch ms */
  date: number;
  isRead: boolean;
  isStarred: boolean;
  /** 草稿在阅读区用另一套按钮（发送 / 编辑 / 删除）。 */
  isDraft: boolean;
  htmlBody?: string | null;
  textBody?: string | null;
  attachments: EngineAttachment[];
}

export interface PerformActionArgs {
  kind: string;
  target: { messages?: number[]; threads?: number[] };
  params?: Record<string, unknown> | null;
}
