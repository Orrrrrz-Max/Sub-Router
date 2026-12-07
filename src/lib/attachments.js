/* Turns a dropped file into something a chat model can read.

   Two shapes come out of here:
   - `kind: 'text'`  → extracted plain text, inlined into the prompt as a
     <file> block. Works with every model, including the ones without vision.
   - `kind: 'image'` → a downscaled data URL, sent as an `image_url` part.
     Only vision-capable models will accept it; that is the upstream's call.

   The heavy parsers (pdf / docx / xlsx) are dynamic imports so a visitor who
   never attaches a spreadsheet never downloads SheetJS. */

export const MAX_FILES = 6;
export const MAX_BYTES = 12 * 1024 * 1024;
export const MAX_CHARS = 60_000;
const IMAGE_MAX_EDGE = 1400;
const MAX_PDF_PAGES = 60;
const MAX_SHEET_ROWS = 300;
const MAX_SHEETS = 8;

/* Extensions we can read as plain UTF-8. mime is empty for most code files,
   so the extension is the reliable signal. */
const TEXT_EXT = new Set([
  'txt', 'text', 'md', 'markdown', 'mdx', 'rst', 'csv', 'tsv', 'json', 'jsonl',
  'ndjson', 'log', 'yaml', 'yml', 'xml', 'html', 'htm', 'css', 'scss', 'less',
  'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'vue', 'svelte', 'py', 'java', 'c',
  'h', 'cpp', 'hpp', 'cc', 'cs', 'go', 'rs', 'rb', 'php', 'swift', 'kt',
  'scala', 'sql', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd', 'ini', 'conf',
  'cfg', 'toml', 'env', 'properties', 'srt', 'vtt', 'tex', 'r', 'm', 'lua',
  'pl', 'gradle', 'dockerfile', 'makefile', 'gitignore', 'editorconfig',
]);

const SHEET_EXT = new Set(['xlsx', 'xlsm', 'xls', 'ods']);
const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif']);

const extOf = (name) => (String(name || '').split('.').pop() || '').toLowerCase();
const newId = () => `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const clamp = (value, max) => {
  const text = String(value || '');
  if (text.length <= max) return { text, truncated: false };
  return { text: text.slice(0, max), truncated: true };
};

const normalize = (raw) =>
  String(raw || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();

function textResult(base, raw, extra = {}) {
  const clean = normalize(raw);
  if (!clean) return { ...base, status: 'error', code: 'empty' };
  const { text, truncated } = clamp(clean, MAX_CHARS);
  return {
    ...base,
    kind: 'text',
    status: 'ready',
    text,
    chars: text.length,
    truncated,
    ...extra,
  };
}

async function readImage(base, file) {
  let bitmap = null;
  try {
    bitmap = await createImageBitmap(file);
  } catch (e) {
    bitmap = null;
  }
  if (!bitmap) {
    // Last resort: hand the browser's own bytes over untouched.
    if (file.size > 3 * 1024 * 1024) return { ...base, status: 'error', code: 'unsupported' };
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('read'));
      reader.readAsDataURL(file);
    }).catch(() => '');
    if (!dataUrl) return { ...base, status: 'error', code: 'readFailed' };
    return { ...base, kind: 'image', status: 'ready', width: 0, height: 0, dataUrl };
  }

  const scale = Math.min(1, IMAGE_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, width, height);
  if (typeof bitmap.close === 'function') bitmap.close();
  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  return { ...base, kind: 'image', status: 'ready', width, height, dataUrl };
}

async function readPdf(base, file) {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist/build/pdf.mjs'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
  }).promise;

  const pages = Math.min(doc.numPages, MAX_PDF_PAGES);
  const total = doc.numPages;
  const chunks = [];
  let chars = 0;
  for (let n = 1; n <= pages && chars < MAX_CHARS; n += 1) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    let out = '';
    let lastY = null;
    let lastX = null;
    for (const item of content.items) {
      const str = item?.str;
      if (typeof str !== 'string' || !str) continue;
      const x = item.transform?.[4] ?? 0;
      const y = item.transform?.[5] ?? 0;
      if (lastY !== null && Math.abs(y - lastY) > 2) out += '\n';
      else if (lastX !== null && x - lastX > 14) out += ' ';
      out += str;
      lastY = y;
      lastX = x + (item.width || 0);
    }
    if (out.trim()) {
      chunks.push(`[page ${n}]\n${out.trim()}`);
      chars += out.length;
    }
    page.cleanup?.();
  }
  await doc.destroy?.();

  if (!chunks.length) return { ...base, status: 'error', code: 'noText' };
  return textResult(base, chunks.join('\n\n'), {
    docKind: 'pdf',
    pageCount: total,
    ...(total > pages ? { note: `${pages}/${total} pages` } : {}),
  });
}

async function readDocx(base, file) {
  const mod = await import('mammoth');
  const mammoth = mod.default || mod;
  const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return textResult(base, value, { docKind: 'docx' });
}

async function readSheet(base, file) {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array' });
  const chunks = [];
  for (const name of wb.SheetNames.slice(0, MAX_SHEETS)) {
    const sheet = wb.Sheets[name];
    if (!sheet) continue;
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
    const rows = csv.split('\n');
    const kept = rows.slice(0, MAX_SHEET_ROWS);
    const cut = kept.length < rows.length ? `\n[… ${rows.length - kept.length} more rows]` : '';
    chunks.push(`[sheet: ${name}]\n${kept.join('\n')}${cut}`);
  }
  if (!chunks.length) return { ...base, status: 'error', code: 'empty' };
  return textResult(base, chunks.join('\n\n'), {
    docKind: 'sheet',
    sheetCount: wb.SheetNames.length,
  });
}

/** Read one File. Always resolves — failures come back as `status: 'error'`. */
export async function readAttachment(file) {
  const base = {
    id: newId(),
    name: file?.name || 'file',
    size: file?.size || 0,
    ext: extOf(file?.name),
  };
  if (!file) return { ...base, status: 'error', code: 'readFailed' };
  if (file.size > MAX_BYTES) return { ...base, status: 'error', code: 'tooLarge' };

  const ext = base.ext;
  try {
    if (/^image\//.test(file.type) || IMAGE_EXT.has(ext)) return await readImage(base, file);
    if (ext === 'pdf' || file.type === 'application/pdf') return await readPdf(base, file);
    if (ext === 'docx' || ext === 'doc') return await readDocx(base, file);
    if (SHEET_EXT.has(ext)) return await readSheet(base, file);
    if (TEXT_EXT.has(ext) || /^text\//.test(file.type)) {
      return textResult(base, await file.text(), { docKind: 'text' });
    }
    // Unknown: sniff the head for a NUL byte before declaring it binary.
    const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
    if (!head.includes(0)) return textResult(base, await file.text(), { docKind: 'text' });
    return { ...base, status: 'error', code: 'unsupported' };
  } catch (e) {
    return { ...base, status: 'error', code: 'readFailed' };
  }
}

/** Keep the useful fields, drop the base64 payload before localStorage. */
export function persistAttachment(a) {
  if (!a) return a;
  const { dataUrl, ...rest } = a;
  return rest;
}

/** Drop text too, when the storage budget is already blown. */
export const dropAttachmentText = (a) =>
  a ? { ...persistAttachment(a), text: undefined, chars: undefined } : a;

/**
 * Build the message the API actually sees. Text files become <file> blocks
 * appended to the user's own words; images become `image_url` parts.
 */
export function toRequestMessage(message) {
  const ready = (message.attachments || []).filter((a) => a.status === 'ready');
  const images = ready.filter((a) => a.kind === 'image' && a.dataUrl);
  const docs = ready.filter((a) => a.kind !== 'image' && a.text);

  let body = String(message.content || '').trim();
  if (docs.length) {
    const blocks = docs
      .map(
        (a) =>
          `<file name="${a.name}" format="${a.docKind || a.ext || 'text'}">\n${a.text}\n</file>`,
      )
      .join('\n\n');
    body = body ? `${body}\n\n${blocks}` : blocks;
  }

  if (!images.length) return { role: message.role, content: body };

  const content = [{ type: 'text', text: body || 'Describe the attached image.' }];
  for (const a of images) {
    content.push({ type: 'image_url', image_url: { url: a.dataUrl } });
  }
  return { role: message.role, content };
}
