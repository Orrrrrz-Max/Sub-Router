import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, PanelLeft } from 'lucide-react';

/**
 * 窗口顶部 36px 条。
 *
 * 官方截图（1612×877 物理 ÷ 1.25 = 1290×702 CSS）里这一条占 0..36：
 *   · 聊天页左侧依次是「收起侧栏」「后退」「前进」三个图标，随后是菜单
 *   · 设置页只剩菜单
 *   · 菜单为文件 / 编辑 / 视图 / 帮助，13px、#6d6e6f
 *   · 右侧 138px 是 Windows 原生窗口按钮（titleBarOverlay 预留）
 *
 * 菜单内容按 Windows 惯例给，快捷键与官方一致；点开走原生 Menu.popup。
 */

const MENUS = {
  文件: [
    ['新建聊天', 'Ctrl+N', 'new'],
    ['打开文件夹…', '', 'folder'],
    ['设置…', 'Ctrl+,', 'settings'],
    ['——'],
    ['关闭窗口', 'Ctrl+W', 'close'],
  ],
  编辑: [
    ['撤销', 'Ctrl+Z', 'undo'],
    ['重做', 'Ctrl+Y', 'redo'],
    ['——'],
    ['剪切', 'Ctrl+X', 'cut'],
    ['复制', 'Ctrl+C', 'copy'],
    ['粘贴', 'Ctrl+V', 'paste'],
    ['全选', 'Ctrl+A', 'selectAll'],
  ],
  视图: [
    ['重新加载', 'Ctrl+R', 'reload'],
    ['强制重新加载', 'Ctrl+Shift+R', 'forceReload'],
    ['开发者工具', 'F12', 'devtools'],
    ['——'],
    ['实际大小', 'Ctrl+0', 'zoomReset'],
    ['放大', 'Ctrl+=', 'zoomIn'],
    ['缩小', 'Ctrl+-', 'zoomOut'],
    ['——'],
    ['全屏', 'F11', 'fullscreen'],
  ],
  帮助: [
    ['键盘快捷键', 'Ctrl+K', 'keys'],
    ['关于 wetoken agent', '', 'about'],
  ],
};

export default function CodexTitlebar({ view = 'chat', onNew, onSettings, onHistory, canBack, canForward }) {
  const [open, setOpen] = useState('');
  const barRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (barRef.current && !barRef.current.contains(event.target)) setOpen('');
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);

  const run = async (action) => {
    setOpen('');
    const bridge = window.wetokenTitlebar;
    if (bridge && action !== 'new' && action !== 'settings' && action !== 'keys' && action !== 'folder') {
      await bridge.invoke(action);
      return;
    }
    if (action === 'new') onNew?.();
    else if (action === 'settings') onSettings?.();
    else if (action === 'keys') onSettings?.('keyboard');
    else if (action === 'folder') window.wetokenCodex?.pickFolder?.();
    else if (bridge) await bridge.invoke(action);
  };

  return (
    <div className="cx-titlebar" ref={barRef}>
      <div className="cx-titlebar__nav" data-view={view}>
        {view === 'chat' ? (
          <>
            <button
              type="button"
              className="cx-titlebar__icon"
              title="收起侧栏"
              onClick={onHistory}
              style={{ WebkitAppRegion: 'no-drag' }}
            >
              <PanelLeft size={15} />
            </button>
            <button
              type="button"
              className="cx-titlebar__icon"
              title="后退"
              data-off={canBack ? undefined : 'on'}
              disabled={!canBack}
              style={{ WebkitAppRegion: 'no-drag' }}
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              className="cx-titlebar__icon"
              title="前进"
              data-off={canForward ? undefined : 'on'}
              disabled={!canForward}
              style={{ WebkitAppRegion: 'no-drag' }}
            >
              <ChevronRight size={15} />
            </button>
          </>
        ) : null}
      </div>

      <div className="cx-titlebar__menu">
        {Object.keys(MENUS).map((label) => (
          <div className="cx-titlebar__item" key={label}>
            <button
              type="button"
              className="cx-titlebar__btn"
              data-on={open === label ? 'on' : undefined}
              onClick={() => setOpen(open === label ? '' : label)}
              style={{ WebkitAppRegion: 'no-drag' }}
            >
              {label}
            </button>
            {open === label ? (
              <div className="cx-menu">
                {MENUS[label].map((row, index) =>
                  row.length === 1 ? (
                    <div className="cx-menu__sep" key={`sep-${index}`} />
                  ) : (
                    <button
                      type="button"
                      className="cx-menu__row"
                      key={row[0]}
                      onClick={() => run(row[2])}
                    >
                      <span>{row[0]}</span>
                      {row[1] ? <kbd>{row[1]}</kbd> : null}
                    </button>
                  ),
                )}
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <span className="cx-titlebar__drag" />
    </div>
  );
}
