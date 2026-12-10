/**
 * 桌面客户端下载配置。
 *
 * ## 为什么用 GitHub Releases 而不是放进 public/
 *
 * 安装包 172MiB，而 Cloudflare Pages 单文件硬上限是 25MiB —— 差近 7 倍，
 * 根本放不进去。R2 可以放，但开 R2 需要绑支付方式，多一道门槛。
 * GitHub Releases 单文件上限 2GB，免费且带宽不受限，是这个体量下最省事的
 * 选择。`releases/latest/download/<文件名>` 是永久链接：以后发新版只要
 * 上传同名附件，站内按钮自动指向最新版，**不需要改代码、不需要重新部署**。
 *
 * ## 改版本号时要动哪几个值
 *
 * 发新版时只需要改 version 和 sizeMb，mirrorUrl 里的文件名保持不变
 * （因为 releases/latest 会自动指向新版本）。如果哪天换了文件名，
 * 记得同步改 mirrorUrl。
 */

/** GitHub 发布仓库与资产名（两者配合构成永久链接） */
const RELEASE_REPO = 'Orrrrrz-Max/wetoken-agent';
/**
 * 资产名刻意不带版本号。
 *
 * 因为链接走的是 `releases/latest/download/<asset>`：GitHub 会把 latest
 * 解析成最新那个 release，再在这个 release 里找同名附件。只要每次发版都用
 * 同一个资产名，链接就永远指向最新包，站内代码一行都不用改。
 * 一旦把版本号写进文件名，v1.1.0 的链接就断了。
 */
const RELEASE_ASSET = 'wetoken-agent-setup-x64.exe';

/** 站内备用目录：留空时按钮只走 Release 直链 */
export const DOWNLOAD_BASE = '/downloads';

export const AGENT_BUILD = {
  /** 产品名，出现在按钮下方的元信息里 */
  name: 'wetoken agent',
  /** 展示用版本号。发新版时改这里 */
  version: '1.0.0',
  /** 安装包体积（MB），用于展示"要下多久"。发新版时改这里 */
  sizeMb: 172,
  /** 安装包文件名，用于 download 属性 */
  file: 'wetoken-agent-setup-x64.exe',
  /**
   * 直链。走 releases/latest 永久路径，发新版无需改这里。
   * 下载页会优先用它，只有它为空时才回退到站内路径。
   */
  mirrorUrl: `https://github.com/${RELEASE_REPO}/releases/latest/download/${RELEASE_ASSET}`,
  /** Release 页面地址，供"其他版本"链接使用 */
  releasePage: `https://github.com/${RELEASE_REPO}/releases`,
};

/** 站内备用路径（mirrorUrl 为空时才会用到） */
export const downloadHref = `${DOWNLOAD_BASE}/${AGENT_BUILD.file}`;

/** 体积展示：小于 1024MB 用 MB，否则换成 GB */
export function formatSize(mb) {
  if (!Number.isFinite(mb) || mb <= 0) return '';
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`;
}
