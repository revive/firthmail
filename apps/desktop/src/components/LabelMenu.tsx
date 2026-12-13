import { useState } from 'react';
import type { EngineLabel } from '../types';
import { LABEL_COLORS } from '../labelColors';

interface Props {
  /** 可选的自定义标签（引擎的自动标签不列出来）。 */
  labels: EngineLabel[];
  /** 这封邮件当前带的标签 id。 */
  selected: number[];
  onToggle: (label: EngineLabel, on: boolean) => void;
  onCreate: (name: string, color: string) => Promise<EngineLabel | null>;
  /** 打开标签管理（改名 / 换色 / 删除）。 */
  onManage: () => void;
  onClose: () => void;
}

/** 给邮件打标签的弹出菜单：勾选已有标签，或当场新建一个。 */
export default function LabelMenu({
  labels,
  selected,
  onToggle,
  onCreate,
  onManage,
  onClose,
}: Props) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState(LABEL_COLORS[0]);

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const created = await onCreate(trimmed, color);
    if (created) {
      onToggle(created, true);
      setName('');
      setCreating(false);
      onClose();
    }
  };

  return (
    <div className="label-menu" role="menu">
      <div className="label-menu-title">标签</div>
      {labels.length === 0 && !creating && <div className="label-menu-empty">还没有标签</div>}
      {labels.map((label) => {
        const on = selected.includes(label.id);
        return (
          <button
            key={label.id}
            className={`label-menu-item ${on ? 'on' : ''}`}
            role="menuitemcheckbox"
            aria-checked={on}
            onClick={() => {
              // 点一下就关：和右键菜单里的勾选一样，不需要再点「关闭」。
              onToggle(label, !on);
              onClose();
            }}
          >
            <span className="label-dot" style={{ background: label.color }} />
            <span className="label-menu-name">{label.name}</span>
            <span className="label-menu-check">{on ? '✓' : ''}</span>
          </button>
        );
      })}
      {creating ? (
        <div className="label-menu-create">
          <input
            value={name}
            autoFocus
            placeholder="标签名"
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void submit();
              if (event.key === 'Escape') setCreating(false);
            }}
          />
          <div className="label-colors">
            {LABEL_COLORS.map((swatch) => (
              <button
                key={swatch}
                className={`label-swatch ${color === swatch ? 'active' : ''}`}
                style={{ background: swatch }}
                title={swatch}
                onClick={() => setColor(swatch)}
              />
            ))}
          </div>
          <div className="label-menu-actions">
            <button className="primary" onClick={() => void submit()}>
              创建
            </button>
            <button onClick={() => setCreating(false)}>取消</button>
          </div>
        </div>
      ) : (
        <button className="label-menu-new" onClick={() => setCreating(true)}>
          ＋ 新建标签…
        </button>
      )}
      <button
        className="label-menu-close"
        onClick={() => {
          onManage();
          onClose();
        }}
      >
        管理标签…
      </button>
    </div>
  );
}
