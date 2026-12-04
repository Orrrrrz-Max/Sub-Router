import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowUp,
  Download,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Paperclip,
  Sparkles,
  X,
} from 'lucide-react';
import { getSiteModels } from '../api';
import {
  chatCompletion,
  editImage,
  generateImage,
  getApiKey,
  readImageResult,
  readTextResult,
  saveApiKey,
  clearApiKey,
} from '../api/generation';

const MAX_EDGE = 1536;

/** Downscale before upload: relay payloads and browser memory both suffer on 4K photos. */
async function compressImage(file) {
  if (!file.type.startsWith('image/')) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1_500_000) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.85),
    );
    if (!blob) return file;
    const name = (file.name || 'upload').replace(/\.[^.]+$/, '');
    return new File([blob], `${name}.jpg`, { type: 'image/jpeg' });
  } catch (e) {
    return file;
  }
}

const fileToDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

export default function Create() {
  const { t } = useTranslation();
  const [models, setModels] = useState([]);
  const [modelId, setModelId] = useState('');
  const [prompt, setPrompt] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState([]);

  const [key, setKey] = useState(() => getApiKey());
  const [keyDraft, setKeyDraft] = useState('');
  const [showKey, setShowKey] = useState(() => !getApiKey());

  const fileRef = useRef(null);
  const areaRef = useRef(null);

  useEffect(() => {
    let alive = true;
    getSiteModels()
      .then((res) => {
        if (!alive) return;
        const list = (res?.data?.data || []).filter((m) =>
          ['chat', 'image'].includes(m.category) && m.enabled !== false,
        );
        setModels(list);
        const firstImage = list.find((m) => m.category === 'image');
        setModelId((prev) => prev || firstImage?.model_name || list[0]?.model_name || '');
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const activeModel = useMemo(
    () => models.find((m) => m.model_name === modelId) || null,
    [models, modelId],
  );
  const isImageModel = activeModel?.category === 'image';

  const chatModels = models.filter((m) => m.category === 'chat');
  const imageModels = models.filter((m) => m.category === 'image');

  const onPickFile = async (event) => {
    const picked = event.target.files?.[0];
    event.target.value = '';
    if (!picked) return;
    if (!picked.type.startsWith('image/')) {
      setError(t('create.errorImageOnly'));
      return;
    }
    const compressed = await compressImage(picked);
    const url = await fileToDataUrl(compressed);
    setFile(compressed);
    setPreview(String(url));
    setError('');
  };

  const clearFile = () => {
    setFile(null);
    setPreview('');
    if (fileRef.current) fileRef.current.value = '';
  };

  const submit = async (event) => {
    event?.preventDefault?.();
    const text = prompt.trim();
    if (!text || busy || !activeModel) return;

    // A key that was pasted but never saved still counts. Demanding a click on
    // "save" before the first prompt is a trap — people type the key and go
    // straight to the box.
    if (!getApiKey() && keyDraft.trim()) {
      saveApiKey(keyDraft);
      setKey(getApiKey());
      setKeyDraft('');
      setShowKey(false);
    }

    if (!getApiKey()) {
      setShowKey(true);
      setError(t('create.errorNoKey'));
      return;
    }

    setBusy(true);
    setError('');
    const startedAt = Date.now();

    try {
      if (isImageModel) {
        const json = file
          ? await editImage({ model: activeModel.model_name, prompt: text, file })
          : await generateImage({ model: activeModel.model_name, prompt: text });
        const image = readImageResult(json);
        if (!image) throw new Error(t('create.errorNoImage'));
        setItems((prev) => [
          {
            id: `img-${startedAt}`,
            kind: 'image',
            prompt: text,
            src: image.src,
            revised: image.revised,
          },
          ...prev,
        ]);
      } else {
        const content = file
          ? [
              { type: 'text', text },
              { type: 'image_url', image_url: { url: preview } },
            ]
          : text;
        const json = await chatCompletion({
          model: activeModel.model_name,
          messages: [{ role: 'user', content }],
        });
        const answer = readTextResult(json);
        if (!answer) throw new Error(t('create.errorNoText'));
        setItems((prev) => [
          { id: `txt-${startedAt}`, kind: 'text', prompt: text, text: answer },
          ...prev,
        ]);
      }
      setPrompt('');
      clearFile();
    } catch (err) {
      if (err?.message === 'NO_KEY') {
        setShowKey(true);
        setError(t('create.errorNoKey'));
      } else if (err?.message === 'TIMEOUT') {
        setError(t('create.errorTimeout'));
      } else if (err?.status === 401) {
        setShowKey(true);
        setError(t('create.errorBadKey'));
      } else if (err?.status === 429) {
        setError(t('create.errorRate'));
      } else {
        setError(err?.message || t('create.errorGeneric'));
      }
    } finally {
      setBusy(false);
    }
  };

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  const saveKey = () => {
    if (!keyDraft.trim()) return;
    const persisted = saveApiKey(keyDraft);
    setKey(getApiKey());
    setKeyDraft('');
    setShowKey(false);
    setError(persisted ? '' : t('create.keyMemoryOnly'));
  };

  const resetKey = () => {
    clearApiKey();
    setKey('');
    setShowKey(true);
  };

  const download = (item) => {
    const a = document.createElement('a');
    a.href = item.src;
    a.download = `wetoken-${item.id}.png`;
    a.rel = 'noopener';
    a.click();
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-20 pt-32 sm:pt-36">
      <header className="mb-8">
        <p className="mb-2 flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.16em] text-[var(--page-text-muted)]">
          <Sparkles className="h-3.5 w-3.5" />
          {t('create.eyebrow')}
        </p>
        <h1 className="text-[clamp(1.9rem,3.4vw,2.6rem)] font-medium leading-[1.15] tracking-[-0.02em] text-[var(--page-text)]">
          {t('create.title')}
        </h1>
        <p className="mt-3 max-w-[52ch] text-[14px] leading-[1.7] text-[var(--page-text-secondary)]">
          {t('create.subtitle')}
        </p>
      </header>

      {/* Key setup */}
      {showKey ? (
        <section className="mb-6 rounded-2xl border border-[var(--page-card-border)] bg-[var(--page-card-bg)] p-5">
          <div className="mb-2 flex items-center gap-2 text-[13px] font-medium text-[var(--page-text)]">
            <KeyRound className="h-4 w-4" />
            {t('create.keyTitle')}
          </div>
          <p className="mb-4 text-[13px] leading-[1.65] text-[var(--page-text-secondary)]">
            {t('create.keyDesc')}{' '}
            <Link to="/tokens" className="underline underline-offset-2 hover:text-[var(--page-text)]">
              {t('create.goTokens')}
            </Link>
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  saveKey();
                }
              }}
              placeholder="sk-..."
              spellCheck={false}
              autoComplete="off"
              className="h-11 flex-1 rounded-xl border border-[var(--page-input-border)] bg-[var(--page-select-bg)] px-3 font-mono text-[13px] text-[var(--page-text)] outline-none focus:border-[var(--page-text)]/40"
            />
            <button
              type="button"
              onClick={saveKey}
              className="h-11 rounded-xl bg-[var(--page-text)] px-5 text-[13px] font-medium text-[var(--page-bg)] transition-opacity hover:opacity-88"
            >
              {t('create.keySave')}
            </button>
          </div>
        </section>
      ) : (
        <div className="mb-4 flex items-center justify-between text-[12px] text-[var(--page-text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <KeyRound className="h-3.5 w-3.5" />
            {t('create.keyReady', { tail: key.slice(-4) })}
          </span>
          <button type="button" onClick={resetKey} className="underline underline-offset-2 hover:text-[var(--page-text)]">
            {t('create.keyChange')}
          </button>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={submit}
        className="rounded-2xl border border-[var(--page-card-border)] bg-[var(--page-card-bg)] p-3 transition-shadow focus-within:shadow-[0_6px_26px_rgba(17,19,24,0.07)]"
      >
        {preview && (
          <div className="relative mb-3 inline-block">
            <img src={preview} alt="" className="h-20 w-20 rounded-xl object-cover" />
            <button
              type="button"
              onClick={clearFile}
              className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-[var(--page-text)] text-[var(--page-bg)]"
              aria-label={t('create.removeFile')}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <textarea
          ref={areaRef}
          rows={2}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={isImageModel ? t('create.imagePlaceholder') : t('create.chatPlaceholder')}
          className="max-h-60 min-h-[64px] w-full resize-none bg-transparent px-2 py-2 text-[15px] leading-[1.6] text-[var(--page-text)] outline-none placeholder:text-[var(--page-text-muted)]"
        />

        <div className="flex items-center gap-2 px-1 pb-0.5">
          <input ref={fileRef} type="file" accept="image/*" onChange={onPickFile} className="hidden" />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--page-card-border)] px-3 text-[12.5px] text-[var(--page-text-secondary)] transition-colors hover:border-[var(--page-text)]/25 hover:text-[var(--page-text)]"
          >
            <Paperclip className="h-3.5 w-3.5" />
            {t('create.attach')}
          </button>

          <label className="relative inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--page-card-border)] px-3 text-[12.5px] text-[var(--page-text-secondary)]">
            {isImageModel ? <ImageIcon className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
            <select
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              className="max-w-[190px] appearance-none bg-transparent pr-1 text-[12.5px] text-[var(--page-text)] outline-none"
            >
              {imageModels.length > 0 && (
                <optgroup label={t('create.groupImage')}>
                  {imageModels.map((m) => (
                    <option key={m.id} value={m.model_name}>
                      {m.display_name || m.model_name}
                    </option>
                  ))}
                </optgroup>
              )}
              {chatModels.length > 0 && (
                <optgroup label={t('create.groupChat')}>
                  {chatModels.map((m) => (
                    <option key={m.id} value={m.model_name}>
                      {m.display_name || m.model_name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>

          <span className="ml-auto hidden text-[11.5px] text-[var(--page-text-muted)] sm:block">
            {t('create.billingNote')}
          </span>

          <button
            type="submit"
            disabled={busy || !prompt.trim()}
            className="grid h-9 w-9 place-items-center rounded-full bg-[var(--page-text)] text-[var(--page-bg)] transition-opacity disabled:opacity-35"
            aria-label={t('create.send')}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowUp className="h-4 w-4" strokeWidth={2.2} />
            )}
          </button>
        </div>
      </form>

      {error && (
        <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
          {error}
        </p>
      )}

      {/* Results */}
      <div className="mt-8 space-y-4">
        {items.length === 0 && !busy && (
          <p className="rounded-2xl border border-dashed border-[var(--page-card-border)] px-5 py-10 text-center text-[13px] text-[var(--page-text-muted)]">
            {t('create.empty')}
          </p>
        )}

        {items.map((item) => (
          <article
            key={item.id}
            className="rounded-2xl border border-[var(--page-card-border)] bg-[var(--page-card-bg)] p-4"
          >
            <p className="mb-3 text-[12.5px] text-[var(--page-text-muted)]">{item.prompt}</p>
            {item.kind === 'image' ? (
              <div>
                <img
                  src={item.src}
                  alt={item.prompt}
                  className="w-full rounded-xl border border-[var(--page-card-border)]"
                />
                <div className="mt-3 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => download(item)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--page-card-border)] px-3 py-1.5 text-[12.5px] text-[var(--page-text)] hover:border-[var(--page-text)]/30"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {t('create.download')}
                  </button>
                  {item.revised && (
                    <span className="text-[12px] text-[var(--page-text-muted)]">{item.revised}</span>
                  )}
                </div>
              </div>
            ) : (
              <p className="whitespace-pre-wrap text-[14px] leading-[1.75] text-[var(--page-text)]">
                {item.text}
              </p>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
