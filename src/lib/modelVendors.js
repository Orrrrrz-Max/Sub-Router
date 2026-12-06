/**
 * Model → brand mapping + intra-brand ordering for the console model picker.
 *
 * The console only knows a model's `model_name` (e.g. `claude-opus-4-1`,
 * `gpt-4o-mini`, `qwen-max`), so the brand is derived from the name. Order
 * matters: the first rule that matches wins, and stricter patterns (exact
 * prefixes) come before looser ones. Anything unrecognised falls into a
 * single "other" group instead of disappearing.
 *
 * Inside a brand the list is ordered the way the vendor itself orders models:
 * newest generation first, then the vendor's own tier ladder (GPT: Sol >
 * Astra > Terra > Luna, Claude: Opus > Sonnet > Haiku, Gemini: Pro > Flash…),
 * then build/release dates newest-first. Pure cleanliness suffixes (preview /
 * exp / uncensored / abliterated) sink below the plain model of the same tier,
 * and the raw backend order is only a last-resort tie-break, so the pane no
 * longer mirrors whatever order the upstream happened to return.
 */
const RULES = [
  { id: 'claude', label: 'Claude', test: /claude|anthropic/i },
  {
    id: 'openai',
    label: 'GPT',
    test: /(^|[/_.-])(gpt|chatgpt|openai|dall-?e|whisper|sora|o[1-9](?![0-9])|text-embedding)/i,
  },
  { id: 'gemini', label: 'Gemini', test: /gemini|gemma|palm-?2|google/i },
  { id: 'deepseek', label: 'DeepSeek', test: /deepseek/i },
  { id: 'moonshot', label: 'Kimi', test: /kimi|moonshot/i },
  { id: 'qwen', label: 'Qwen', test: /qwen|qwq|wanx|tongyi/i },
  { id: 'zhipu', label: 'GLM', test: /glm|zhipu|chatglm/i },
  { id: 'grok', label: 'Grok', test: /grok/i },
  { id: 'mistral', label: 'Mistral', test: /mistral|mixtral|codestral|pixtral/i },
  { id: 'midjourney', label: 'Midjourney', test: /midjourney/i },
  { id: 'doubao', label: '豆包', test: /doubao|seedream|seedance|seed-|bytedance/i },
];

export const OTHER_VENDOR_ID = 'other';

export function vendorOf(modelName) {
  const name = String(modelName || '');
  const hit = RULES.find((rule) => rule.test.test(name));
  return hit ? hit.id : OTHER_VENDOR_ID;
}

export function vendorLabel(vendorId, otherLabel = '其他') {
  const hit = RULES.find((rule) => rule.id === vendorId);
  return hit ? hit.label : otherLabel;
}

/**
 * The vendor's own tier ladder, best first. A model matches the first entry
 * whose word appears in its name; unknown tiers rank after every known one, so
 * an unknown variant never jumps ahead of a flagship.
 */
const VARIANT_LADDER = {
  openai: ['sol', 'astra', 'terra', 'luna', 'pro', 'omni', 'o', 'mini', 'nano', 'image'],
  claude: ['opus', 'sonnet', 'fable', 'haiku', 'thinking'],
  gemini: ['ultra', 'pro', 'flash-lite', 'flash', 'nano-banana', 'omni', 'image'],
  deepseek: ['pro', 'flash', 'vision'],
  moonshot: ['pro', 'code', 'thinking'],
  qwen: ['max', 'plus', 'omni', 'turbo', 'flash', 'vl'],
  zhipu: ['prime', 'plus', 'flashx', 'flash', 'air'],
  grok: ['heavy', 'build-fast', 'fast', 'quality', 'imagine'],
  doubao: ['pro', 'hd', 'fast', 'mini', 'lite'],
  other: ['pro', 'max', 'plus', 'turbo', 'fast', 'flash', 'lite', 'mini'],
};

/* Same tier, but a variant tag that signals a preview / unrestricted /
   abliterated / rebuilt sibling: it should sit *behind* the plain model it
   derives from. */
const NOISE_WORDS = [
  'preview',
  'exp',
  'uncensored',
  'abliterated',
  'nsfw',
  'proxy',
  'cloud',
  'build',
  'latest',
];

/**
 * Some vendors order models inside one generation by *release time* rather
 * than by tier ladder (OpenAI ships `6.1 Terra` before `6.1 Sol`, but
 * `6.2 Sol` before `6.2 Astra`). No public API exposes that order, so the
 * generations we have seen are recorded here by hand; anything missing falls
 * back to the tier ladder below. Keys are the parsed version (`6.2` → "6,2").
 */
const GENERATION_ORDER = {
  openai: {
    '6.2': ['sol', 'astra'],
    '6.1': ['terra', 'sol'],
    '6': ['astra', 'sol', 'luna'],
    '5.6': ['sol', 'terra', 'luna'],
  },
};

function generationTier(version, modelName, vendorId) {
  const table = GENERATION_ORDER[vendorId];
  if (!table) return -1;
  const order = table[version.join('.')];
  if (!order) return -1;
  const raw = `-${String(modelName || '').toLowerCase().replace(/[^a-z0-9.]+/g, '-')}-`;
  const index = order.findIndex((word) => raw.includes(`-${word}-`));
  return index;
}

const RESOLUTION_TOKEN = /^\d+k$/;

/* Parameter counts (`27b`, `72b`, `8b`) behave like a derivative tag: the
   vendor lists them next to the flagship, not above it. */
const SIZE_TOKEN = /^\d+(?:\.\d+)?[bm]$/;

/** Split a model name into lowercase word/number chunks (dots stay in 6.2). */
function tokenize(name) {
  return String(name || '')
    .toLowerCase()
    .split(/[^a-z0-9.]+/)
    .filter(Boolean);
}

/** `0731`, `1017`, `20251001` — build stamps, not versions. */
function isDateToken(token) {
  if (/^\d{8}$/.test(token)) return true;
  if (!/^\d{4}$/.test(token)) return false;
  const mm = Number(token.slice(0, 2));
  const dd = Number(token.slice(2));
  return mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31;
}

function dateValue(token) {
  if (!token) return 0;
  if (/^\d{8}$/.test(token)) return Number(token);
  const mm = Number(token.slice(0, 2));
  const dd = Number(token.slice(2));
  return Number(`2026${String(mm).padStart(2, '0')}${String(dd).padStart(2, '0')}`);
}

/**
 * Pull the generation out of a model name.
 *
 * Vendors write the same thing three ways — `gpt-6.2-sol`, `claude-opus-4-8`,
 * `kimi-k3.1-pro` — so the version is the first number group, keeping both its
 * dotted parts and a following bare digit (`4-8` → 4.8). A trailing one- or
 * two-letter suffix sticks to the number (`gpt-4o` → 4 with tag `o`,
 * `hy4flash` is scanned by the fallback).
 */
function parseName(name) {
  const tokens = tokenize(name);
  let version = [];
  const used = new Set();
  let suffix = '';

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (isDateToken(token)) break;
    const match = /^([a-z]{0,4})(\d+(?:\.\d+)*)([a-z]{0,2})$/.exec(token);
    if (!match) continue;
    const parts = match[2].split('.').map(Number);
    used.add(i);
    /* `claude-opus-4-8`: the second digit is the minor, not a new number.
       Date stamps (`deepseek-v4-flash-0731`) are never a minor. */
    while (
      !match[3] &&
      i + 1 < tokens.length &&
      /^\d{1,2}$/.test(tokens[i + 1]) &&
      !isDateToken(tokens[i + 1]) &&
      parts.length === 1
    ) {
      parts.push(Number(tokens[i + 1]));
      i += 1;
      used.add(i);
    }
    version = parts;
    /* `gpt-4o`: the letter rides along as a tier word, so `4o` sorts ahead of
       `4o-mini` instead of falling through to "unknown tier". */
    suffix = match[3];
    break;
  }

  if (version.length === 0) {
    const digits = String(name).match(/\d+/);
    if (digits) version = [Number(digits[0])];
  }

  /* The tier word can sit before the number (`claude-opus-4-8`,
     `gemini-3.1-pro`) as often as after it, so the whole name is scanned and
     only the version/date/resolution chunks are dropped. */
  const words = tokens.filter(
    (token, i) => !used.has(i) && !isDateToken(token) && !RESOLUTION_TOKEN.test(token),
  );
  if (suffix) words.push(suffix);

  const build = tokens.find((token, i) => isDateToken(token) && !used.has(i)) || '';

  return { version, build, words };
}

function compareVersions(a, b) {
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const left = a[i] ?? 0;
    const right = b[i] ?? 0;
    if (left !== right) return right - left;
  }
  return 0;
}

function tierRank(modelName, words, vendorId) {
  const ladder = VARIANT_LADDER[vendorId] || [];
  /* Two haystacks because vendors hyphenate tiers inconsistently: the joined
     token list catches `gpt-4o` → `o`, the raw name catches compound tiers
     such as `flash-lite` that the tokenizer splits in two. */
  const joined = `-${words.join('-')}-`;
  const raw = `-${String(modelName || '').toLowerCase().replace(/[^a-z0-9.]+/g, '-')}-`;
  for (let i = 0; i < ladder.length; i += 1) {
    const needle = `-${ladder[i]}-`;
    if (joined.includes(needle) || raw.includes(needle)) return i;
  }
  /* No tier word at all = the plain model, which vendors list ahead of its own
     derivatives (`gpt-5.4` before `gpt-5.4-mini`, `seedance-2.0` before
     `seedance-2.0-hd-cloud`) unless a recorded generation order says else.
     A variant tag without a known tier (`-27b-uncensored`) still sits behind
     the flagship, so it can never win by being "plain". */
  if (words.some((word) => NOISE_WORDS.includes(word) || SIZE_TOKEN.test(word))) {
    return ladder.length;
  }
  return -0.5;
}

function noiseRank(words) {
  return words.filter((word) => NOISE_WORDS.includes(word)).length;
}

function compareNames(a, b) {
  const left = String(a.model_name || '').toLowerCase();
  const right = String(b.model_name || '').toLowerCase();
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * Order one brand's models the way the vendor orders them: generation
 * descending, then the vendor's tier ladder, then newest build, then plain
 * before derivative, then alphabetical so the result never depends on the
 * upstream order.
 */
export function sortModelsForVendor(models, vendorId) {
  return models
    .map((model) => ({ model, parsed: parseName(model.model_name) }))
    .sort((a, b) => {
      const byVersion = compareVersions(a.parsed.version, b.parsed.version);
      if (byVersion) return byVersion;

      /* A recorded release order wins over any ladder guess. */
      const genA = generationTier(a.parsed.version, a.model.model_name, vendorId);
      const genB = generationTier(b.parsed.version, b.model.model_name, vendorId);
      if (genA !== genB) {
        if (genA === -1) return 1;
        if (genB === -1) return -1;
        return genA - genB;
      }

      const byTier =
        tierRank(a.model.model_name, a.parsed.words, vendorId) -
        tierRank(b.model.model_name, b.parsed.words, vendorId);
      if (byTier) return byTier;

      const byNoise = noiseRank(a.parsed.words) - noiseRank(b.parsed.words);
      if (byNoise) return byNoise;

      const byBuild = dateValue(b.parsed.build) - dateValue(a.parsed.build);
      if (byBuild) return byBuild;

      /* Same tier, same build: the plainer name wins (`glm-5.3` before
         `glm-5.3-flashx` never happens — that is a tier — but
         `gpt-image-2.6` before `gpt-image-2.6-4k` does). */
      const byExtra = a.parsed.words.length - b.parsed.words.length;
      if (byExtra) return byExtra;

      return compareNames(a.model, b.model);
    })
    .map((entry) => entry.model);
}

/**
 * Left-column order. The upstream model list has no stable brand order (it is
 * whatever the aggregate happened to return), so the brands are listed in the
 * order users look for them and "其他" always sinks to the bottom. A brand
 * added upstream later lands just above "其他" instead of disappearing.
 */
const BRAND_ORDER = [
  'openai',
  'claude',
  'gemini',
  'grok',
  'deepseek',
  'qwen',
  'moonshot',
  'zhipu',
  'doubao',
  'mistral',
  'midjourney',
];

function brandRank(vendorId) {
  if (vendorId === OTHER_VENDOR_ID) return 999;
  const index = BRAND_ORDER.indexOf(vendorId);
  return index === -1 ? 500 : index;
}

export function groupByVendor(models, otherLabel = '其他') {
  const groups = [];
  const byId = new Map();
  models.forEach((model) => {
    const id = vendorOf(model.model_name);
    let group = byId.get(id);
    if (!group) {
      group = { id, label: vendorLabel(id, otherLabel), models: [] };
      byId.set(id, group);
      groups.push(group);
    }
    group.models.push(model);
  });
  return groups
    .map((group) => ({ ...group, models: sortModelsForVendor(group.models, group.id) }))
    .sort((a, b) => brandRank(a.id) - brandRank(b.id));
}

/**
 * One pricing block can hold several brands — the nameless "其他" vendor on
 * this site carries seedance, seedream, wan, mimo and embedding models — so a
 * single ladder is not enough. Bucket by the brand derived from the name,
 * order the buckets like the sidebar, and hand each bucket to its own ladder.
 */
export function sortModelsByBrand(models) {
  const byId = new Map();
  models.forEach((model) => {
    const id = vendorOf(model.model_name);
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(model);
  });
  return [...byId.entries()]
    .sort((a, b) => brandRank(a[0]) - brandRank(b[0]))
    .flatMap(([id, list]) => sortModelsForVendor(list, id));
}

/**
 * Shelf order for the vendor filter row and the vendor blocks on /pricing.
 * The backend returns vendors in whatever order its own table happens to hold
 * (MiniMax first, Anthropic last), and the blocks used to inherit that — so
 * every alias of one vendor shares a rank here. Unknown names land between the
 * known ones and the nameless "其他" bucket, which always closes the page.
 */
const VENDOR_NAME_GROUPS = [
  ['openai'],
  ['anthropic', 'claude'],
  ['google', 'gemini'],
  ['xai', 'grok'],
  ['deepseek'],
  ['阿里巴巴', 'alibaba', 'qwen', '通义千问', '阿里云', 'aliyun'],
  ['moonshot', 'kimi', '月之暗面'],
  ['智谱', 'zhipu', 'glm', 'chatglm'],
  ['字节跳动', 'bytedance', 'doubao', '豆包', 'volcengine', '火山引擎'],
  ['minimax'],
  ['百度', 'baidu', 'ernie', '文心'],
  ['腾讯', 'tencent', 'hunyuan', '混元'],
  ['讯飞', 'iflytek', 'spark', '星火'],
  ['快手', 'kuaishou', 'kling', '可灵'],
  ['meta', 'llama'],
  ['mistral'],
  ['cohere'],
  ['零一万物', 'lingyiwanwu'],
];

const VENDOR_UNKNOWN_RANK = 500;
export const VENDOR_LAST_RANK = 900;

export function vendorNameRank(name) {
  const key = String(name || '').trim().toLowerCase();
  if (!key) return VENDOR_LAST_RANK;
  for (let i = 0; i < VENDOR_NAME_GROUPS.length; i += 1) {
    if (VENDOR_NAME_GROUPS[i].some((alias) => key === alias || key.includes(alias))) {
      return i;
    }
  }
  return VENDOR_UNKNOWN_RANK;
}
