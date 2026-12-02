import { useMemo, useRef, useState } from 'react';
import { suggest, type Contact } from '../addressBook';
import {
  addRecipient,
  parseRecipients,
  recipientLabel,
  removeRecipient,
  type RecipientFieldId,
} from '../recipients';

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** 地址簿里的条目，用来补全。 */
  contacts: Contact[];
  placeholder?: string;
  autoFocus?: boolean;
  /** 这个输入框对应哪个字段，拖动时用来告诉目标从哪儿来。 */
  field: RecipientFieldId;
  /** 从别的字段拖过来一条地址。 */
  onTransfer?: (text: string, from: RecipientFieldId) => void;
}

const DRAG_TYPE = 'application/x-firthmail-recipient';

/** 逗号、分号也算"这一条输完了"。 */
const COMMIT_KEYS = [',', ';', '，', '；'];

/**
 * 收件人字段：每条地址是一个气泡，可以整条拖动到别的收件人字段（像 Outlook），
 * 也可以点 × 去掉；后面的输入框继续输入并带地址簿补全。
 */
export default function RecipientInput({
  value,
  onChange,
  contacts,
  placeholder,
  autoFocus = false,
  field,
  onTransfer,
}: Props) {
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [dropping, setDropping] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const chips = useMemo(() => parseRecipients(value), [value]);
  const suggestions = useMemo(
    () => (open ? suggest(contacts, draft) : []),
    [open, contacts, draft],
  );

  const commit = (text: string) => {
    onChange(addRecipient(value, text));
    setDraft('');
    setOpen(false);
    setActive(0);
    inputRef.current?.focus();
  };

  const commitDraft = () => {
    if (draft.trim()) commit(draft);
  };

  const pick = (contact: Contact) => {
    commit(contact.name ? `${contact.name} <${contact.email}>` : contact.email);
  };

  return (
    <span
      className={`recipient-field ${dropping ? 'drop-target' : ''}`}
      onDragOver={(event) => {
        // 一律接受：拖拽期间 dataTransfer 里只有类型列表，而且某些版本不暴露
        // 自定义类型；如果这里不 preventDefault，浏览器就显示"禁止"光标。
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        setDropping(true);
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={(event) => {
        const payload = event.dataTransfer.getData(DRAG_TYPE);
        setDropping(false);
        if (!payload) return;
        event.preventDefault();
        try {
          const parsed = JSON.parse(payload) as { text?: string; field?: RecipientFieldId };
          if (parsed.text && parsed.field && parsed.field !== field) {
            onTransfer?.(parsed.text, parsed.field);
          }
        } catch {
          // 别的程序拖来的数据，忽略。
        }
      }}
    >
      {chips.map((chip) => (
        <span
          key={chip}
          className="recipient-chip"
          title={`${chip}（可拖到抄送 / 密件抄送）`}
          draggable
          onDragStart={(event) => {
            event.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ text: chip, field }));
            event.dataTransfer.effectAllowed = 'move';
          }}
        >
          <span className="chip-label">{recipientLabel(chip)}</span>
          <button
            type="button"
            className="chip-remove"
            title="移除"
            aria-label="移除"
            onClick={() => onChange(removeRecipient(value, chip))}
          >
            ×
          </button>
        </span>
      ))}
      <input
        ref={inputRef}
        value={draft}
        placeholder={chips.length === 0 ? placeholder : ''}
        autoFocus={autoFocus}
        onChange={(event) => {
          const text = event.target.value;
          // 输入了分隔符：把前面那段变成一条气泡。
          const separator = COMMIT_KEYS.find((key) => text.includes(key));
          if (separator) {
            const [head, ...rest] = text.split(separator);
            setDraft(rest.join(separator));
            if (head.trim()) commit(head);
            return;
          }
          setDraft(text);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={(event) => {
          if (suggestions.length > 0) {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setActive((index) => (index + 1) % suggestions.length);
              return;
            }
            if (event.key === 'ArrowUp') {
              event.preventDefault();
              setActive((index) => (index - 1 + suggestions.length) % suggestions.length);
              return;
            }
            if (event.key === 'Enter' || event.key === 'Tab') {
              event.preventDefault();
              pick(suggestions[Math.min(active, suggestions.length - 1)]);
              return;
            }
            if (event.key === 'Escape') {
              event.preventDefault();
              setOpen(false);
              return;
            }
          }
          if (event.key === 'Enter' || event.key === 'Tab') {
            if (draft.trim()) {
              event.preventDefault();
              commitDraft();
            }
          } else if (event.key === 'Backspace' && draft === '' && chips.length > 0) {
            // 退格删掉最后一个气泡，和常见邮件客户端一致。
            onChange(removeRecipient(value, chips[chips.length - 1]));
          }
        }}
        onBlur={() => {
          commitDraft();
          window.setTimeout(() => setOpen(false), 120);
        }}
      />
      {suggestions.length > 0 && (
        <ul className="contact-suggest" role="listbox" aria-label="地址簿候选">
          {suggestions.map((contact, index) => (
            <li
              key={contact.id}
              role="option"
              aria-selected={index === active}
              className={index === active ? 'active' : undefined}
              onMouseDown={(event) => {
                event.preventDefault();
                pick(contact);
              }}
            >
              <span className="contact-name">{contact.name || contact.email}</span>
              {contact.name && <span className="contact-email">{contact.email}</span>}
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}
