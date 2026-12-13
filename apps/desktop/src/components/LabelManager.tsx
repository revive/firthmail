import { useState } from 'react';
import type { EngineLabel } from '../types';
import { LABEL_COLORS, normalizeLabelColor } from '../labelColors';

interface Props {
  labels: EngineLabel[];
  onClose: () => void;
  /** 改名 / 换色。返回是否成功（成功才会更新界面）。 */
  onSave: (label: EngineLabel, name: string, color: string) => Promise<boolean>;
  onDelete: (label: EngineLabel) => Promise<boolean>;
}

/** 标签管理：改名、换色（调色板）、删除。 */
export default function LabelManager({ labels, onClose, onSave, onDelete }: Props) {
  const [editing, setEditing] = useState<number | null>(null);
  const [draftName, setDraftName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const commitName = async (label: EngineLabel) => {
    const name = draftName.trim();
    setEditing(null);
    if (!name || name === label.name) return;
    const ok = await onSave(label, name, label.color);
    if (!ok) setError(`「${name}」没改成（可能重名）`);
  };

  const recolor = async (label: EngineLabel, color: string) => {
    if (color === normalizeLabelColor(label.color)) return;
    const ok = await onSave(label, label.name, color);
    if (!ok) setError(`「${label.name}」的颜色没改成`);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="管理标签">
      <div className="modal modal-wide label-manager">
        <h1>管理标签</h1>
        <p className="form-note">
          改名或换色会立即生效；删除标签会把邮件上的这个标签一起去掉（邮件本身不动）。
        </p>
        {error && <div className="form-error">{error}</div>}
        <div className="label-manager-list">
          {labels.length === 0 && <div className="list-empty">还没有标签</div>}
          {labels.map((label) => (
            <div key={label.id} className="label-manager-row">
              <span className="label-dot" style={{ background: label.color }} />
              {editing === label.id ? (
                <input
                  className="label-manager-name"
                  value={draftName}
                  autoFocus
                  onChange={(event) => setDraftName(event.target.value)}
                  onBlur={() => void commitName(label)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void commitName(label);
                    if (event.key === 'Escape') setEditing(null);
                  }}
                />
              ) : (
                <button
                  className="label-manager-name as-text"
                  title="点击改名"
                  onClick={() => {
                    setDraftName(label.name);
                    setEditing(label.id);
                  }}
                >
                  {label.name}
                </button>
              )}
              <span className="label-manager-colors">
                {LABEL_COLORS.map((color) => (
                  <button
                    key={color}
                    className={`label-swatch ${normalizeLabelColor(label.color) === color ? 'active' : ''}`}
                    style={{ background: color }}
                    title={color}
                    onClick={() => void recolor(label, color)}
                  />
                ))}
              </span>
              <button
                className="label-manager-delete"
                onClick={async () => {
                  const ok = await onDelete(label);
                  if (!ok) setError(`「${label.name}」没删掉`);
                }}
              >
                删除
              </button>
            </div>
          ))}
        </div>
        <div className="modal-actions">
          <button onClick={onClose}>关闭</button>
        </div>
      </div>
    </div>
  );
}
