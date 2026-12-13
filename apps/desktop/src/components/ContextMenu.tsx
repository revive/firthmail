import { useEffect, useRef, useState } from 'react';

export interface ContextMenuItem {
  label: string;
  shortcut?: string;
  /** Red label: the action throws mail away. */
  danger?: boolean;
  disabled?: boolean;
  /** 悬停展开的二级菜单；有它时点击不直接执行动作。 */
  submenu?: ContextMenuItem[];
  /** 标签前面那个小色块的颜色（#rrggbb）。 */
  dot?: string;
  onSelect?: () => void;
}

interface Props {
  /** Where the pointer was, in viewport coordinates. */
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
}

/** A right-click menu: closes on an outside click, Escape, or a chosen item. */
export default function ContextMenu({ x, y, items, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [openSubmenu, setOpenSubmenu] = useState<number | null>(null);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  // 贴着窗口边缘右键时别让菜单跑出可见范围。
  const width = 196;
  const height = items.length * 30 + 8;
  const left = Math.max(4, Math.min(x, window.innerWidth - width - 4));
  const top = Math.max(4, Math.min(y, window.innerHeight - height - 4));
  // 二级菜单向右展开；右边放不下就翻到左侧。
  const submenuLeft = left + width + 2 > window.innerWidth - 200 ? 'auto' : '100%';
  const submenuRight = submenuLeft === 'auto' ? '100%' : 'auto';

  const choose = (item: ContextMenuItem) => {
    if (item.submenu) return;
    item.onSelect?.();
    onClose();
  };

  return (
    <div ref={ref} className="context-menu" style={{ left, top }} role="menu">
      {items.map((item, index) => (
        <div
          key={`${item.label}-${index}`}
          className="context-menu-row"
          onMouseEnter={() => setOpenSubmenu(item.submenu ? index : null)}
        >
          <button
            role="menuitem"
            className={item.danger ? 'danger' : undefined}
            disabled={item.disabled}
            aria-haspopup={item.submenu ? 'menu' : undefined}
            aria-expanded={item.submenu ? openSubmenu === index : undefined}
            onClick={() => {
              // 悬停展开；点一下也能展开（触控板/键盘用户不必悬停）。
              if (item.submenu) {
                setOpenSubmenu(index);
                return;
              }
              choose(item);
            }}
          >
            <span className="context-menu-label">
              {item.dot && <span className="label-dot" style={{ background: item.dot }} />}
              {item.label}
            </span>
            {item.submenu ? (
              <em className="context-menu-arrow">▸</em>
            ) : (
              item.shortcut && <em>{item.shortcut}</em>
            )}
          </button>
          {item.submenu && openSubmenu === index && (
            <div
              className="context-menu context-submenu"
              role="menu"
              style={{ left: submenuLeft, right: submenuRight, top: 0 }}
            >
              {item.submenu.map((child, childIndex) => (
                <button
                  key={`${child.label}-${childIndex}`}
                  role="menuitem"
                  className={child.danger ? 'danger' : undefined}
                  disabled={child.disabled}
                  onClick={() => choose(child)}
                >
                  <span className="context-menu-label">
                    {child.dot && <span className="label-dot" style={{ background: child.dot }} />}
                    {child.label}
                  </span>
                  {child.shortcut && <em>{child.shortcut}</em>}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
