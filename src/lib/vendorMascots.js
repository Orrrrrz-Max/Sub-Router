/**
 * Vendor mascots for the square group tiles on the API keys page.
 *
 * The designs follow the widely circulated "AI 娘" character conventions the
 * Chinese community settled on (萌娘百科 entries for 鲸鱼娘 / Claude娘 / 千问娘 /
 * GLM娘 / Seed娘 …): the hair colour, head accessory, outfit palette and prop of
 * each character are what makes a tile recognisable at 150px. The artwork here
 * is drawn for this site — no community illustration is copied — so it can ship
 * commercially.
 *
 * `vendor_category` is free text typed by operators, so matching is done on a
 * normalised string exactly like `vendorMarks.js`; first match wins.
 */
import workbuddy from '../components/vendor-mascots/workbuddy.webp';
import anthropic from '../components/vendor-mascots/anthropic.webp';
import openai from '../components/vendor-mascots/openai.webp';
import google from '../components/vendor-mascots/google.webp';
import xai from '../components/vendor-mascots/xai.webp';
import deepseek from '../components/vendor-mascots/deepseek.webp';
import qwen from '../components/vendor-mascots/qwen.webp';
import moonshot from '../components/vendor-mascots/moonshot.webp';
import zhipu from '../components/vendor-mascots/zhipu.webp';
import doubao from '../components/vendor-mascots/doubao.webp';
import minimax from '../components/vendor-mascots/minimax.webp';
import kling from '../components/vendor-mascots/kling.webp';
import meta from '../components/vendor-mascots/meta.webp';
import xiaomi from '../components/vendor-mascots/xiaomi.webp';
import hunyuan from '../components/vendor-mascots/hunyuan.webp';
import imageGen from '../components/vendor-mascots/image.webp';

const MASCOTS = [
  { src: workbuddy, test: /workbuddy/ },
  { src: anthropic, test: /anthropic|claude|克劳德/ },
  { src: openai, test: /openai|open\s*ai|chatgpt|^gpt/ },
  { src: google, test: /google|gemini|deepmind|谷歌|双子/ },
  { src: xai, test: /\bxai\b|x-?ai|grok/ },
  { src: deepseek, test: /deepseek|深度求索/ },
  { src: qwen, test: /alibaba|aliyun|qwen|阿里巴巴|阿里|通义|千问/ },
  { src: moonshot, test: /moonshot|kimi|月之暗面/ },
  { src: zhipu, test: /zhipu|glm|智谱|知谱/ },
  { src: doubao, test: /bytedance|doubao|豆包|字节|seedream|seedance/ },
  { src: minimax, test: /minimax|mini\s*max|海螺/ },
  { src: kling, test: /kuaishou|kling|可灵|快手/ },
  { src: meta, test: /meta|llama/ },
  { src: xiaomi, test: /xiaomi|mimo|小米/ },
  { src: hunyuan, test: /tencent|hunyuan|混元|腾讯/ },
];

/** Groups with no vendor category (e.g. 图像生成) still deserve a face. */
const BY_GROUP_NAME = [
  { src: imageGen, test: /图像|绘图|绘画|image|video|视频|音频/ },
];

const normalize = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\s_\-./·]+/g, '');

/** Mascot image url for a group, or "" when we have nothing for it. */
export function vendorMascotFor(category, groupName) {
  const key = normalize(category);
  if (key) {
    const hit = MASCOTS.find((entry) => entry.test.test(key));
    if (hit) return hit.src;
  }
  const fallbackKey = normalize(groupName);
  if (fallbackKey) {
    const hit = BY_GROUP_NAME.find((entry) => entry.test.test(fallbackKey));
    if (hit) return hit.src;
  }
  return '';
}
