import React, { useMemo, useRef, useState } from 'react';
import { useReveal } from '../lib/reveal';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, Download as DownloadIcon, MonitorDown, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSite } from '../context/SiteContext';
import { buildStreaks } from '../components/download/streaks';
import EmbeddedPreview from '../components/download/EmbeddedPreview';
import { AGENT_BUILD, downloadHref, formatSize } from '../constants/agentBuild';
import '../styles/download.css';

/**
 * 桌面客户端下载落地页。
 *
 * 视觉参照 trans86.com/studio —— 纯白纸面、衬线大字、近黑全圆角胶囊、
 * 满屏斜向短线段。区别只有一个：他们内嵌 Claude Code，我们内嵌 Codex，
 * 所以页面上的说辞和预览界面全部围绕 Codex 讲。
 *
 * 页面结构（自上而下）：
 *   标识 → 主标题 → 一句话说明 → 下载/登录/了解按钮组 → 版本元信息
 *   → 内嵌界面预览 → 能力清单 → 三步安装 → 底部收尾
 */
export default function Download() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { site } = useSite();
  const [started, setStarted] = useState(false);

  /* 粒子只生成一次：种子固定，重渲染不会让背景跳 */
  const streaks = useMemo(() => buildStreaks(96), []);
  const revealRef = useRef(null);
  useReveal(revealRef);

  const size = formatSize(AGENT_BUILD.sizeMb);
  const siteName = site?.name || 'wetoken';

  const handleDownload = () => {
    setStarted(true);

    /*
     * 两种情况要走不同的打开方式，否则体验会坏：
     *
     * 1. 外链（GitHub Release）
     *    `a.download` 对跨域 URL 是无效的 —— 浏览器只对同源链接尊重这个属性。
     *    硬用 <a download> 的结果是：当前页被导航走，用户看到 GitHub 的下载页，
     *    误以为"点错了/没反应"，还丢失了站内浏览状态。
     *    所以改成新标签页打开，原页面原地不动，下载在后台开始。
     *
     * 2. 站内路径（未来若放回 public/downloads）
     *    同源，download 属性有效，直接触发下载、不跳页，体验最好。
     */
    const href = AGENT_BUILD.mirrorUrl || downloadHref;
    const isExternal = /^https?:\/\//i.test(href);

    if (isExternal) {
      window.open(href, '_blank', 'noopener,noreferrer');
      return;
    }

    const a = document.createElement('a');
    a.href = href;
    a.download = AGENT_BUILD.file;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const feats = [
    { key: 'codex', name: t('downloadPage.featCodexName'), desc: t('downloadPage.featCodexDesc') },
    { key: 'models', name: t('downloadPage.featModelsName'), desc: t('downloadPage.featModelsDesc') },
    { key: 'local', name: t('downloadPage.featLocalName'), desc: t('downloadPage.featLocalDesc') },
  ];

  const steps = [
    { n: '01', title: t('downloadPage.step1Title'), desc: t('downloadPage.step1Desc') },
    { n: '02', title: t('downloadPage.step2Title'), desc: t('downloadPage.step2Desc') },
    { n: '03', title: t('downloadPage.step3Title'), desc: t('downloadPage.step3Desc') },
  ];

  return (
    <div className="dl-page" ref={revealRef}>
      <div className="dl-field" aria-hidden="true">
        {streaks.map((s) => (
          <i
            key={s.id}
            className="dl-streak"
            style={{
              left: s.left,
              top: s.top,
              height: s.height,
              background: s.background,
              animationDelay: s.delay,
              animationDuration: s.duration,
            }}
          />
        ))}
      </div>

      <div className="dl-shell" style={{ paddingTop: 72, textAlign: 'center' }}>
        {/* 标识：小圆角方块 + 产品名，和参考站顶部的 mark 同构 */}
        <span className="dl-mark">
          <span className="dl-mark__ico">
            <MonitorDown size={12} />
          </span>
          {AGENT_BUILD.name}
        </span>

        {/* 标题刻意不带任何空格：首尾空格在 JSX 里会被折叠或保留得不可控，
            跨语言时最容易多出一个"缝隙"。中文用 margin 给间距，西文靠
            单词间的天然空格 —— 所以只有"前置是拉丁字母结尾"时才需要补空格。
            `isLatin` 判断由下面的样式变量完成，这里不写死。 */}
        <h1 className="dl-title" data-lang={i18n.resolvedLanguage || i18n.language || 'zh'}>
          <span className="dl-title__lead">{t('downloadPage.titleLead')}</span>
          <span className="dl-title__mono">Codex</span>
          <span className="dl-title__tail">{t('downloadPage.titleTail')}</span>
        </h1>

        <p className="dl-lede">{t('downloadPage.lede', { site: siteName })}</p>

        <div className="dl-actions">
          <button type="button" className="dl-btn-primary" onClick={handleDownload}>
            {started ? <Check size={15} /> : <DownloadIcon size={15} />}
            {started ? t('downloadPage.downloading') : t('downloadPage.download')}
          </button>

          {user ? (
            <Link to="/dashboard" className="dl-btn-ghost">
              {t('downloadPage.openConsole')}
              <ArrowRight size={14} />
            </Link>
          ) : (
            <Link to="/login" className="dl-btn-ghost">
              {t('downloadPage.login')}
            </Link>
          )}

          <Link to="/pricing" className="dl-btn-ghost">
            {t('downloadPage.learnMore')}
          </Link>
        </div>

        <p className="dl-meta">
          {t('downloadPage.version', { version: AGENT_BUILD.version })}
          {size ? ` · ${size}` : ''}
          {` · Windows x64`}
        </p>

        {started && (
          <div className="dl-alert">
            <Sparkles size={13} style={{ flex: 'none', marginTop: 2 }} />
            <span>{t('downloadPage.placeholderNotice')}</span>
          </div>
        )}

        <EmbeddedPreview />

        <div className="dl-feats">
          {feats.map((f, i) => (
            <div key={f.key} className="dl-feat" data-reveal style={{ '--reveal-delay': `${i * 70}ms` }}>
              <div className="dl-feat__name">{f.name}</div>
              <p className="dl-feat__desc">{f.desc}</p>
            </div>
          ))}
        </div>

        <div className="dl-steps">
          {steps.map((s, i) => (
            <div key={s.n} className="dl-step" data-reveal style={{ '--reveal-delay': `${i * 90}ms` }}>
              <div className="dl-step__num">{s.n}</div>
              <h3 className="dl-step__title">{s.title}</h3>
              <p className="dl-step__desc">{s.desc}</p>
            </div>
          ))}
        </div>

        <div className="dl-foot" data-reveal>
          <Link to={user ? '/dashboard' : '/register'} className="dl-btn-primary">
            {user ? t('downloadPage.openConsole') : t('downloadPage.getStarted')}
            <ArrowRight size={15} />
          </Link>
          <p className="dl-foot__note">
            © {new Date().getFullYear()} {siteName}
            {` · `}
            {t('downloadPage.footNote')}
          </p>
        </div>
      </div>
    </div>
  );
}
