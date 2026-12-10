/**
 * 桌面客户端下载配置。
 *
 * 只有一个地方需要改：把安装包放进站点 public/downloads/ 之后，
 * 这里的 path / version / sizeMb 对齐即可，页面会自动读取。
 *
 * 为什么把"体积"写成常量而不是读文件头：前端在浏览器里拿不到本地文件大小，
 * 而入站时按体积展示是这类下载页的惯例（用户关心的是"要不要等很久"）。
 */

/** 站点内安装包目录。文件放进去就生效，无需改代码。 */
export const DOWNLOAD_BASE = '/downloads';

export const AGENT_BUILD = {
  /** 产品名，出现在按钮下方的元信息里 */
  name: 'wetoken agent',
  /** 展示用版本号。和 desktop/package.json 的 version 保持一致 */
  version: '1.0.0',
  /** 安装包体积（MB），用于展示"要下多久" */
  sizeMb: 181,
  /** 主安装包文件名（放在 public/downloads/ 下） */
  file: 'wetoken-agent-windows-x64.exe',
  /** 备用直链。为空时按钮只走站内路径 */
  mirrorUrl: '',
};

/** 主安装包的完整路径 */
export const downloadHref = `${DOWNLOAD_BASE}/${AGENT_BUILD.file}`;

/** 体积展示：小于 1024MB 用 MB，否则换成 GB */
export function formatSize(mb) {
  if (!Number.isFinite(mb) || mb <= 0) return '';
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`;
}
