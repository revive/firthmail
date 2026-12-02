/**
 * 收件人字段里的地址列表：拆开、拼回、取显示名、增删一条。
 *
 * 组件内部始终把「一串地址」当作值（发送时也是这个格式），拖拽/删除只是
 * 对这一串做增删，保持和 `saveDraft` 的入参一致。
 */

/** 三个收件人字段。 */
export type RecipientFieldId = 'to' | 'cc' | 'bcc';

const SEPARATORS = /[,;，；]/;

/**
 * 拆成一条条地址（去掉空白与空项）。
 *
 * 引号里的逗号是名字的一部分（`"Zhang, San" <z@x.com>`），不能当分隔符，
 * 所以要按字符扫一遍而不是直接 split。
 */
export function parseRecipients(value: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quoted = false;
  for (const char of value) {
    if (char === '"') {
      quoted = !quoted;
      current += char;
      continue;
    }
    if (!quoted && SEPARATORS.test(char)) {
      parts.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  parts.push(current);
  return parts.map((entry) => entry.trim()).filter(Boolean);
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

/** 三个收件人字段的当前值。 */
export interface RecipientValues {
  to: string;
  cc: string;
  bcc: string;
}

/** 发送时用的「名字 + 地址」。 */
export interface ParsedRecipient {
  name: string | null;
  email: string;
}

/**
 * 把字段里的文本拆成收件人。
 *
 * 一条里面可能是 `名字 <a@b>`（地址簿选出来的气泡就是这个形式），也可能只是
 * 一个地址。不能按空白拆——那样 "张三 <a@b>" 会变成 "张三" 和 "<a@b>" 两个
 * 收件人，服务端直接拒信。没有 @ 的片段（例如没写完的输入）直接丢掉。
 */
export function parseAddressList(value: string): ParsedRecipient[] {
  const out: ParsedRecipient[] = [];
  for (const entry of parseRecipients(value)) {
    const angled = /^(.*?)\s*<([^>]+)>\s*$/.exec(entry);
    const email = (angled ? angled[2] : entry).trim();
    if (!email.includes('@')) continue;
    const rawName = angled ? angled[1].trim().replace(/^["']|["']$/g, '').trim() : '';
    out.push({ name: rawName || null, email });
  }
  return out;
}

/** 两条是不是同一个收件人：按地址比较（忽略大小写与显示名）。 */
export function sameRecipient(a: string, b: string): boolean {
  return recipientEmail(a).toLowerCase() === recipientEmail(b).toLowerCase();
}

/**
 * 把一条地址从 `from` 挪到 `to`。
 *
 * 来源按地址（而不是整条文本）删除，避免显示名写法不同导致删不掉；目标里
 * 已经有这个地址就不再追加——所以拖动之后它只会出现在目标字段里一次。
 */
export function moveRecipient(
  values: RecipientValues,
  from: RecipientFieldId,
  to: RecipientFieldId,
  text: string,
): RecipientValues {
  // 防呆：字段名不对（或拖回原字段）时什么都不做，绝不把字段名当成地址。
  if (from === to || !(from in values) || !(to in values)) return values;
  const entry = text.trim();
  // 收件人必须是地址：没有 @ 的文本（例如字段名 "cc"）一律不动。
  if (!entry || !recipientEmail(entry).includes('@')) return values;
  const source = parseRecipients(values[from]).filter((existing) => !sameRecipient(existing, entry));
  const target = parseRecipients(values[to]);
  const already = target.some((existing) => sameRecipient(existing, entry));
  const nextTarget = already ? target : [...target, entry];
  return {
    ...values,
    [from]: joinRecipients(source),
    [to]: joinRecipients(nextTarget),
  };
}

