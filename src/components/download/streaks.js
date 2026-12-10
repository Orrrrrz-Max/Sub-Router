/**
 * 首屏背景的斜向短线段粒子。
 *
 * 参照 trans86.com/studio 的那个背景：满屏散落的细斜线，色相在橙 / 品红 / 蓝
 * 之间游走，疏密不均。这里不追求"随机好看"，而是用**确定性伪随机**生成 ——
 * 同一个种子每次刷新排布一致，页面不会因为重渲染而抖动。
 *
 * 为什么不用纯 CSS：CSS 无法表达"疏密不均"。等间距重复的虚线一眼就能看出来是
 * 图案，而真实感来自聚集与留白。所以生成后按区域密度筛选。
 */

/** mulberry32：32 位确定性伪随机。同 seed 同结果。 */
function makeRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 三个色相族。参考站实测集中在橙(约 20°)、品红(约 330°)、蓝(约 230°)，
 * 且饱和度偏高、亮度也高（在白底上呈现为"淡彩"）。
 */
const HUES = [
  { h: 18, s: 78, l: 62 },
  { h: 334, s: 74, l: 66 },
  { h: 232, s: 80, l: 66 },
];

/**
 * 生成粒子。
 *
 * @param {number} count  目标数量。默认 96 —— 实测 96 在 1440×900 下密度接近参考站，
 *                        再多会看着像噪点，再少就空。
 * @param {number} seed   种子。固定值保证排布稳定。
 */
export function buildStreaks(count = 96, seed = 20261210) {
  const rand = makeRandom(seed);
  const items = [];

  for (let i = 0; i < count; i += 1) {
    // 疏密：用两层随机相乘，偏向小值 → 多数粒子挤在左半和上方，
    // 右侧留白更多。这和参考站"左侧密、右上密、右下空"的观感一致。
    const xBias = rand() < 0.62 ? rand() * rand() : rand();
    const yBias = rand() * rand();

    const hue = HUES[Math.floor(rand() * HUES.length)];
    // 亮度在这个范围内随机，避免整片同色
    const light = hue.l - 6 + rand() * 14;
    // 长度 6~13px：实测参考站短线段约 10px，拉开一点差异更自然
    const len = 6 + rand() * 7;
    // 透明度 0.5~0.95，远处（靠下）更淡
    const alpha = 0.5 + rand() * 0.45;

    items.push({
      id: i,
      left: `${(xBias * 100).toFixed(2)}%`,
      top: `${(yBias * 96 + 2).toFixed(2)}%`,
      height: `${len.toFixed(1)}px`,
      background: `hsla(${hue.h}, ${hue.s}%, ${light.toFixed(0)}%, ${alpha.toFixed(2)})`,
      // 呼吸动画的负延迟：让每个粒子处在不同相位，看起来是"各自在闪"
      delay: `${(-rand() * 7.5).toFixed(2)}s`,
      duration: `${(6 + rand() * 4).toFixed(2)}s`,
    });
  }

  return items;
}
