/**
 * 收件人字段里的地址列表：拆开、拼回、取显示名、增删一条。
 *
 * 组件内部始终把「一串地址」当作值（发送时也是这个格式），拖拽/删除只是
 * 对这一串做增删，保持和 `saveDraft` 的入参一致。
 */

/** 三个收件人字段。 */
export type RecipientFieldId = 'to' | 'cc' | 'bcc';

const SEPARATORS = /[,;，；]/;

/** 拆成一条条地址（去掉空白与空项）。 */
export function parseRecipients(value: string): string[] {
  return value
    .split(SEPARATORS)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/** 拼回一个用逗号分隔的字符串。 */
export function joinRecipients(list: string[]): string {
  return list.join(', ');
}

/** 气泡上显示的名字：`名字 <地址>` 取名字，只有地址就用地址。 */
export function recipientLabel(text: string): string {
  const name = text.split('<')[0]?.trim() ?? '';
  if (name && name !== text) return name.replace(/^["']|["']$/g, '');
  return recipientEmail(text);
}

/** 地址部分：尖括号里的，或者整条就是一个地址。 */
export function recipientEmail(text: string): string {
  const match = /<([^>]+)>/.exec(text);
  return (match ? match[1] : text).trim();
}

/** 去掉一条（按整条文本比较）。 */
export function removeRecipient(value: string, text: string): string {
  return joinRecipients(parseRecipients(value).filter((entry) => entry !== text));
}

/** 追加一条；已经在列表里就不重复添加。 */
export function addRecipient(value: string, text: string): string {
  const entry = text.trim();
  if (!entry) return value;
  const list = parseRecipients(value);
  if (list.some((existing) => existing.toLowerCase() === entry.toLowerCase())) return value;
  return joinRecipients([...list, entry]);
}
