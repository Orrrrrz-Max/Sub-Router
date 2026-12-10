import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowUp, Boxes, Gauge, Receipt, KeyRound, Globe2, ShieldCheck, ScanLine,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSite } from '../../context/SiteContext';
import DotSphere from './DotSphere';
import DotMap from './DotMap';
import LogoWordmark from './LogoWordmark';
import { useReveal } from '../../lib/reveal';

const CARDS = [
  { key: 'endpoint', icon: Boxes, tone: '#E9D9B4' },
  { key: 'routing', icon: ScanLine, tone: '#DEDBD5' },
  { key: 'billing', icon: Receipt, tone: '#DFE5D6' },
];

const SLIDES = [
  { key: 'access', icon: KeyRound, mark: 'Permissionless' },
  { key: 'metering', icon: Gauge, mark: 'Pay as you go' },
  { key: 'reliability', icon: ShieldCheck, mark: 'Always on' },
];

export default function BaiHome() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { site } = useSite();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const areaRef = useRef(null);
  const revealRef = useRef(null);
  useReveal(revealRef);

  const siteName = site?.name || 'B.AI';
  const ctaHref = user ? '/dashboard' : '/register';

  /* Auto-grow the textarea exactly like b.ai (min 21px, max 144px). */
  const resize = () => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  };
  useEffect(resize, [query]);

  useEffect(() => {
    document.documentElement.classList.add('bai-snap');
    return () => document.documentElement.classList.remove('bai-snap');
  }, []);

  useEffect(() => {
    if (paused) return undefined;
    const id = setTimeout(() => setSlide((s) => (s + 1) % SLIDES.length), 6200);
    return () => clearTimeout(id);
  }, [slide, paused]);

  /* The search box is the console's front door. The query is carried to the
     chat page, which drops it into the composer — it is not sent on arrival,
     so the user can still edit it there. */
  const submit = (event) => {
    event?.preventDefault();
    const value = query.trim();
    const target = value ? `/dashboard?q=${encodeURIComponent(value)}` : '/dashboard';

    /* The morph is about the composer, not about what was typed: clicking the
       arrow on an empty box is the most common way in, and bailing out there
       is what made the transition look "missing". Only skip it when there is
       no console to morph into (signed-out users land on /login). */
    if (!user || typeof document.startViewTransition !== 'function') {
      navigate(target);
      return;
    }

    /* Morph the hero composer into the console composer. The transition
       callback must not resolve until the console has actually painted its
       own composer, otherwise the browser snapshots a blank page.
       It also waits for the shell to measure itself: the console writes its
       height from JS after the first paint, and snapshotting before that
       freezes a half-laid-out page — the composer then jumps at the end of
       the morph. A timer poll (not rAF) is used because frames are throttled
       in background tabs and would let the API's own DOM-update budget
       expire. */
    const view = document.startViewTransition(async () => {
      navigate(target);
      const deadline = performance.now() + 900;
      const settle = () => {
        const shell = document.querySelector('.chat-page');
        const box = document.querySelector('.chat-box');
        if (!box) return false;
        // Either the shell has measured itself, or it is not a shell we track.
        return !shell || shell.style.getPropertyValue('--chat-h').length > 0;
      };
      while (!settle() && performance.now() < deadline) {
        await new Promise((r) => setTimeout(r, 16));
      }
      // One more frame so the measured layout is what gets snapshotted.
      await new Promise((r) => setTimeout(r, 24));
    });
    view.finished.catch(() => {});
  };

  /* Pulling the console chunk in while the user is still typing means the
     morph above never has to wait on the network. */
  const warmedRef = useRef(false);
  const warmConsole = () => {
    if (warmedRef.current) return;
    warmedRef.current = true;
    import('../../pages/Chat').catch(() => {});
  };

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  const active = SLIDES[slide];
  const ActiveIcon = active.icon;

  return (
    <div className="bai-home" ref={revealRef}>
      {/* ── 1. Hero: typed wordmark + composer ─────────────────── */}
      <section className="bai-section bai-hero">
        <div className="bai-hero__center">
          <h1 className="bai-hero__title">
            <LogoWordmark src="/wetoken-logo.png" alt={siteName} />
          </h1>

          <form className="bai-search" onSubmit={submit}>
            <div className="bai-search__box">
              <textarea
                ref={areaRef}
                rows={1}
                maxLength={300}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  warmConsole();
                }}
                onKeyDown={onKeyDown}
                placeholder={t('bai.search.placeholder')}
                aria-label={t('bai.search.placeholder')}
                className="bai-search__input"
              />
              <button
                type="submit"
                aria-label={t('bai.search.action')}
                className={`bai-send ${query.trim() ? 'is-armed' : ''}`}
              >
                <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.2} />
              </button>
            </div>
          </form>

        </div>

        <p className="bai-hero__foot">
          <span className="bai-hero__badge">
            <Boxes className="h-3.5 w-3.5" />
          </span>
          {t('bai.hero.footline')}
        </p>
      </section>

      {/* ── 2. Narrative: eyebrow, headline, three capability cards ── */}
      <section className="bai-section bai-band">
        <div className="bai-wrap">
          <p className="bai-eyebrow" data-reveal>{t('bai.home.eyebrow')}</p>
          <h2 className="bai-display" data-reveal style={{ '--reveal-delay': '60ms' }}>{t('bai.home.title')}</h2>
          <div className="bai-rule" data-reveal style={{ '--reveal-delay': '120ms' }} />

          <div className="bai-cards">
            {CARDS.map(({ key, icon: Icon, tone }, i) => (
              <article className="bai-card" key={key} data-reveal style={{ '--reveal-delay': `${i * 90}ms` }}>
                <div className="bai-card__art" style={{ backgroundColor: tone }}>
                  <Icon className="h-12 w-12" strokeWidth={1.15} />
                </div>
                <h3 className="bai-card__title">{t(`bai.home.cards.${key}.title`)}</h3>
                <p className="bai-card__desc">{t(`bai.home.cards.${key}.desc`)}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ── 3. Globe + split headline + slide carousel ─────────── */}
      <section
        className="bai-section bai-vision"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <DotSphere className="bai-vision__globe" dotCount={1500} />

        <div className="bai-wrap bai-vision__inner">
          <h2 className="bai-vision__line bai-vision__line--top" data-reveal>{t('bai.home.visionTop')}</h2>
          <h2 className="bai-vision__line bai-vision__line--bottom" data-reveal style={{ '--reveal-delay': '120ms' }}>{t('bai.home.visionBottom')}</h2>

          <div className="bai-dots" role="tablist" aria-label={t('bai.home.visionLabel')}>
            {SLIDES.map((s, i) => (
              <button
                key={s.key}
                type="button"
                role="tab"
                aria-selected={i === slide}
                aria-label={t(`bai.home.slides.${s.key}.title`)}
                className={`bai-dot ${i === slide ? 'is-active' : ''}`}
                onClick={() => setSlide(i)}
              />
            ))}
          </div>

          <div className="bai-slide" key={active.key}>
            <div className="bai-slide__art">
              <ActiveIcon className="h-9 w-9" strokeWidth={1.2} />
            </div>
            <div className="bai-slide__body">
              <span className="bai-slide__tag">{t(`bai.home.slides.${active.key}.title`)}</span>
              <p className="bai-slide__text">{t(`bai.home.slides.${active.key}.desc`)}</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── 4. World map + closing call to action ──────────────── */}
      <section className="bai-section bai-reach">
        <DotMap className="bai-reach__map" />
        <div className="bai-wrap bai-reach__inner">
          <h2 className="bai-display bai-display--center" data-reveal>{t('bai.home.reachTitle')}</h2>
          <p className="bai-reach__lede" data-reveal style={{ '--reveal-delay': '80ms' }}>{t('bai.home.reachDesc')}</p>
          <div className="bai-reach__actions" data-reveal style={{ '--reveal-delay': '160ms' }}>
            <Link to={ctaHref} className="bai-pill bai-pill--lg">
              {t('bai.hero.ctaPrimary')}
            </Link>
            <Link to="/docs" className="bai-ghost bai-ghost--lg">
              {t('bai.cta.docs')}
            </Link>
          </div>
          <p className="bai-reach__note">
            <Globe2 className="h-3.5 w-3.5" />
            {t('bai.home.reachNote')}
          </p>
        </div>
      </section>
    </div>
  );
}
