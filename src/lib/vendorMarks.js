/**
 * Vendor marks for API group cards.
 *
 * Groups carry a free-text `vendor_category` written by operators, and the same
 * vendor shows up in several spellings ("Open AI" / "OpenAI", "Anthropic" /
 * "Claude 系列", "阿里巴巴" / "阿里云"). Exact matching therefore misses half the
 * rows, so every entry below is a pattern over a normalised string (lower-cased,
 * spaces/punctuation dropped). First match wins — put the narrower brands first.
 *
 * The returned value is a `@lobehub/icons` component name (`VendorIcon` keys),
 * or "" when we have no mark: callers should then render plain text instead of
 * a letter tile, because the group card already draws a bordered chip.
 */
const MARKS = [
  { icon: 'WorkBuddy', test: /workbuddy/ },
  { icon: 'Claude', test: /anthropic|claude|克劳德/ },
  { icon: 'OpenAI', test: /openai|open\s*ai|chatgpt|^gpt/ },
  { icon: 'Gemini', test: /google|gemini|deepmind|谷歌|双子/ },
  { icon: 'XAI', test: /\bxai\b|x-?ai|grok/ },
  { icon: 'DeepSeek', test: /deepseek|深度求索/ },
  { icon: 'Qwen', test: /alibaba|aliyun|qwen|阿里巴巴|阿里|通义/ },
  { icon: 'Moonshot', test: /moonshot|kimi|月之暗面/ },
  { icon: 'Zhipu', test: /zhipu|glm|智谱|知谱/ },
  { icon: 'Doubao', test: /bytedance|doubao|豆包|字节|seedream|seedance/ },
  { icon: 'Minimax', test: /minimax|mini\s*max/ },
  { icon: 'Kling', test: /kuaishou|kling|可灵|快手/ },
  { icon: 'Meta', test: /meta|llama/ },
  { icon: 'XiaomiMiMo', test: /xiaomi|mimo|小米/ },
  { icon: 'Hunyuan', test: /tencent|hunyuan|混元|腾讯/ },
  { icon: 'Spark', test: /iflytek|spark|讯飞|星火/ },
  { icon: 'Mistral', test: /mistral|mixtral/ },
];

const normalize = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_\-./·]+/g, '');

/** `@lobehub/icons` name for an operator-typed vendor category, or "". */
export function vendorMarkFor(category) {
  const key = normalize(category);
  if (!key) return '';
  const hit = MARKS.find((entry) => entry.icon !== 'VendorIcon' && entry.test.test(key));
  return hit ? hit.icon : '';
}
