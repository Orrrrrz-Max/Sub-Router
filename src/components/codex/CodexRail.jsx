import React from 'react';
import { CalendarCheck, Ellipsis, History, Home, Settings } from 'lucide-react';

/**
 * 最左侧 52px 图标栏。
 *
 * 尺寸来自官方窗口实测：整条 52px 宽（1612 物理 ÷ 1.25 = 1289.6 CSS 窗口，
 * 图标栏 0..52.8，右侧 1px #e8e8e8 分隔线，底色同侧栏 #fafafa）。
 * 图标顺序照抄：首页 / 任务 / 历史 / 更多 …… 底部：更新、设置。
 */
export default function CodexRail({ active, onNew, onHistory, onSettings }) {
  return (
    <nav className="cx-railbar" aria-label="主栏">
      <button
        type="button"
        className="cx-railbar__btn is-home"
        data-on={active === 'chat' ? 'on' : undefined}
        onClick={onNew}
        title="新对话"
      >
        <Home size={18} strokeWidth={2.2} fill="currentColor" />
      </button>
      <button type="button" className="cx-railbar__btn" title="任务">
        <CalendarCheck size={17} />
      </button>
      <button type="button" className="cx-railbar__btn" onClick={onHistory} title="历史">
        <History size={17} />
      </button>
      <button type="button" className="cx-railbar__btn" title="更多">
        <Ellipsis size={17} />
      </button>

      <span className="cx-railbar__grow" />

      <button type="button" className="cx-railbar__btn is-avatar" title="账号">
        W
      </button>
      <button
        type="button"
        className="cx-railbar__btn"
        data-on={active === 'settings' ? 'on' : undefined}
        onClick={onSettings}
        title="设置"
      >
        <Settings size={17} />
      </button>
    </nav>
  );
}
