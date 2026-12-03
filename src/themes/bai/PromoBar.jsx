import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getSiteModels } from '../../api';

const FALLBACK_MODELS = [
  'GPT-4o',
  'Claude Sonnet 4',
  'Gemini 2.5 Pro',
  'DeepSeek-V3',
  'Qwen-Max',
  'GLM-4.6',
  'Kimi K2',
  'Grok-4',
];

/**
 * The black promo strip pinned above the nav, mirroring b.ai:
 * a 36px marquee of model names running on a 26s loop, plus a
 * trailing "limited time discount" marker. Hovering pauses it.
 */
export default function BaiPromoBar() {
  const { t } = useTranslation();
  const [models, setModels] = useState([]);

  useEffect(() => {
    getSiteModels()
      .then((res) => {
        if (res.data?.success) setModels(res.data.data || []);
      })
      .catch(() => {});
  }, []);

  const names = useMemo(() => {
    const list = models
      .filter((m) => m.enabled !== false)
      .map((m) => m.display_name || m.model_name)
      .filter(Boolean);
    return list.length ? list.slice(0, 7) : FALLBACK_MODELS;
  }, [models]);

  // Two identical sequences side by side let the track loop seamlessly.
  const sequence = (keyPrefix) => (
    <span className="bai-promo__seq" aria-hidden="true" key={keyPrefix}>
      {names.map((name) => (
        <span className="bai-promo__item" key={`${keyPrefix}-${name}`}>
          <span className="bai-promo__mark" />
          {name}
        </span>
      ))}
      <span className="bai-promo__deal">
        <span className="bai-promo__deal-dot" />
        {t('bai.ticker.note')}
      </span>
    </span>
  );

  return (
    <div className="bai-promo">
      <div className="bai-promo__viewport" aria-label={names.join(', ')}>
        <div className="bai-promo__track">
          {sequence('a')}
          {sequence('b')}
        </div>
      </div>
    </div>
  );
}
