/**
 * Model → brand mapping for the console model picker.
 *
 * The console only knows a model's `model_name` (e.g. `claude-opus-4-1`,
 * `gpt-4o-mini`, `qwen-max`), so the brand is derived from the name. Order
 * matters: the first rule that matches wins, and stricter patterns (exact
 * prefixes) come before looser ones. Anything unrecognised falls into a
 * single "other" group instead of disappearing.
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
 * Group models by brand, keeping the backend's own ordering: a brand appears
 * at the position of its first model, so the pane mirrors the model list the
 * site ships instead of an alphabetical guess.
 */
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
  return groups;
}
