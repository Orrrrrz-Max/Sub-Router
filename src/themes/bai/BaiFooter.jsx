import React from 'react';
import BrandMark from './BrandMark';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

const COLUMNS = [
  { key: 'services', routes: ['/pricing', '/packages', '/apps'] },
  { key: 'platform', routes: ['/official-channels', '/shared-subscriptions', '/marketplace', '/sub-site'] },
];

/**
 * b.ai closes the page with four link columns over the world map, then a
 * single legal line. Same rhythm here, populated with the routes this site
 * actually has.
 */
export default function BaiFooter({ navItems = [], site, siteName = 'B.AI' }) {
  const { t } = useTranslation();

  const columns = COLUMNS.map((col) => ({
    title: t(`bai.footer.${col.key}`),
    items: navItems
      .filter((n) => col.routes.includes(n.to))
      .map((n) => ({ to: n.to, label: n.label })),
  })).filter((col) => col.items.length);

  const docs = navItems.find((n) => n.to === '/docs');
  const development = navItems.find((n) => n.to === '/development');

  return (
    <footer className="bai-footer">
      <div className="bai-footer__inner">
        <div className="bai-footer__brand">
          <BrandMark className="bai-mark" title={siteName} />
          <p className="bai-footer__name">{siteName}</p>
          <p className="bai-footer__tagline">{t('bai.footer.tagline')}</p>
        </div>

        <div className="bai-footer__cols">
          {columns.map((col) => (
            <div className="bai-footer__col" key={col.title}>
              <p className="bai-footer__label">{col.title}</p>
              {col.items.map((item) => (
                <Link key={item.to} to={item.to} className="bai-footer__link">
                  {item.label}
                </Link>
              ))}
            </div>
          ))}

          <div className="bai-footer__col">
            <p className="bai-footer__label">{t('bai.footer.resources')}</p>
            {docs && (
              <Link to={docs.to} className="bai-footer__link">
                {docs.label}
              </Link>
            )}
            {development && (
              <Link to={development.to} className="bai-footer__link">
                {development.label}
              </Link>
            )}
            <Link to="/user-agreement" className="bai-footer__link">
              {t('legal.userAgreement')}
            </Link>
            <Link to="/privacy-policy" className="bai-footer__link">
              {t('legal.privacyPolicy')}
            </Link>
          </div>

          <div className="bai-footer__col">
            <p className="bai-footer__label">{t('bai.footer.contact')}</p>
            {site?.contact_email && (
              <a href={`mailto:${site.contact_email}`} className="bai-footer__link">
                {site.contact_email}
              </a>
            )}
            <Link to="/login" className="bai-footer__link">
              {t('nav.login')}
            </Link>
            <Link to="/register" className="bai-footer__link">
              {t('nav.signUp')}
            </Link>
          </div>
        </div>
      </div>

      <div className="bai-footer__base">
        <p>
          &copy; {new Date().getFullYear()} {siteName}
        </p>
        <p>{t('legal.footerNotice')}</p>
      </div>
    </footer>
  );
}
