/**
 * 模型名只用于「显示」：引擎返回的真实 id 不变，界面上不出现 Codex 品牌词。
 *
 * gpt-5.3-codex-spark → gpt-5.3-spark
 * codex-auto-review   → auto-review
 * GPT-5.3 Codex Spark → GPT-5.3 Spark
 */
export function prettyModel(raw) {
  const text = String(raw || '').trim();
  if (!text) return '模型';

  const tail = text.split('/').pop().split(':').pop();
  const cleaned = tail
    .replace(/[\s_-]*codex[\s_-]*/gi, (match) => (/\s/.test(match) ? ' ' : '-'))
    .replace(/\s{2,}/g, ' ')
    .replace(/[-_]{2,}/g, '-')
    .replace(/^[-_\s]+|[-_\s]+$/g, '')
    .trim();

  return cleaned || '模型';
}
