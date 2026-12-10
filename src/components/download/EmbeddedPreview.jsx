import React from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUp, Folder, Terminal } from 'lucide-react';

/**
 * 内嵌 Codex 界面的轻量仿写。
 *
 * 为什么用 DOM 画而不是贴截图：
 *   1. 截图会随客户端改版而过时，改一次要重新出图；
 *   2. 高清图动辄 300KB+，而这段 DOM 几乎是零成本；
 *   3. DOM 在高分屏上永远清晰，缩放不糊。
 *
 * 它只承担"让人一眼看出这是内嵌 Codex、有项目树/对话/代码 diff/输入框"，
 * 不接任何真实状态，因此没有 props。
 */
/* 展示用的 diff 片段。写成数据而不是直接写进 JSX ——
   代码里的花括号会被 JSX 当成插值表达式解析，这里必须避开。 */
const CODE_LINES = [
  { kind: 'del', text: '- const res = await fetch(url, { signal })' },
  { kind: 'add', text: '+ const res = await withRetry(() =>' },
  { kind: 'add', text: '+   fetch(url, { signal }), { attempts: 3 })' },
];

export default function EmbeddedPreview() {
  const { t } = useTranslation();
  const files = [
    { name: 'src/api/client.ts', ext: '#3178c6', active: true },
    { name: 'src/hooks/useTurn.ts', ext: '#3178c6' },
    { name: 'src/ui/Composer.tsx', ext: '#61dafb' },
    { name: 'package.json', ext: '#8f8f8f' },
  ];

  return (
    <div className="dl-app" role="img" aria-label="wetoken agent 内嵌 Codex 界面预览">
      <div className="dl-app__bar">
        <span className="dl-app__dots">
          <i className="dl-app__dot" />
          <i className="dl-app__dot" />
          <i className="dl-app__dot" />
        </span>
        <span className="dl-app__title">{t('downloadPage.previewTitle')}</span>
        <span style={{ width: 39 }} />
      </div>

      <div className="dl-app__body">
        <aside className="dl-app__rail" aria-hidden="true">
          <p className="dl-app__rail-title">
            <Folder size={11} style={{ display: 'inline', marginRight: 5, verticalAlign: '-1px' }} />
            {t('downloadPage.previewFiles')}
          </p>
          {files.map((f) => (
            <div key={f.name} className={`dl-app__file${f.active ? ' is-active' : ''}`}>
              <i className="dl-app__file-ext" style={{ background: f.ext }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
            </div>
          ))}
        </aside>

        <div className="dl-app__chat" aria-hidden="true">
          <div className="dl-bubble dl-bubble--user">{t('downloadPage.previewUser')}</div>

          <div className="dl-bubble dl-bubble--ai">
            {t('downloadPage.previewAi')}
            <div className="dl-code">
              {CODE_LINES.map((line, i) => (
                <div key={i}>
                  <span className={line.kind === 'del' ? 'dl-code__del' : 'dl-code__add'}>{line.text}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="dl-app__composer">
            <Terminal size={13} style={{ flex: 'none' }} />
            <span>{t('downloadPage.previewComposer')}</span>
            <span className="dl-app__send">
              <ArrowUp size={13} />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
