# 变更说明：多语言分包与全站入场动效

| 项目 | 内容 |
|---|---|
| 版本 | `fe19f28`（功能）+ `e714195`（文档收尾） |
| 分支 | `web` |
| 上线时间 | 2026-12-11 01:24 |
| 线上地址 | https://wetoken.lol |
| 线上入口 | `assets/index-DEr1JYBk.js` + `assets/index-CFycSaIe.css` |
| 改动规模 | 25 个文件，+298 / −155 行 |

---

## 一、变更概要

本次改动包含四项内容，其中第一项是性能优化，第二、三项是交互强化，第四项是工程改造。

| # | 变更 | 类型 | 用户可感知 |
|---|---|---|---|
| 1 | 多语言资源分包加载 | 性能 | 首屏明显变快 |
| 2 | 首页与下载页滚动显现 | 新功能 | 有 |
| 3 | 首页首屏入场动画 | 新功能 | 有 |
| 4 | 构建与部署脚本改造 | 工程 | 无 |

### 核心指标

| 指标 | 改前 | 改后 | 变化 |
|---|---|---|---|
| 主入口 JS（原始） | 1.18 MB | 485.34 kB | **−59%** |
| 主入口 JS（gzip） | 431.26 kB | 176.18 kB | **−59%** |
| 首屏必需语言包 | 14 种全部同步加载 | 2 种（zh/en） | −12 种 |
| 辅助 chunk | 0 | 12 个，各 107–166 kB | 按需加载 |

---

## 二、多语言分包

### 2.1 问题

项目有 18 个多语言覆盖模块，此前全部通过同步 `import` 打入主入口。850 kB 的入口里约 700 kB 是另外 12 种语言——中文用户打开首页也要下载俄语、阿拉伯语、越南语，纯属浪费。

### 2.2 方案

在构建前把 18 个模块按**原有运行时合并顺序**预先摊平，生成 14 个成品语言包，让打包器把非首屏语言切成独立 chunk。

**新增文件**

| 文件 | 行数 | 作用 |
|---|---|---|
| `scripts/build-i18n-bundles.mjs` | 48 | 构建前生成 `src/i18n/bundles/<lang>.json` |
| `src/i18n/bundles/*.json` | 14 个 | 预合并的成品语言包 |

**修改文件**

| 文件 | 变化 |
|---|---|
| `src/i18n/index.js` | +18 / −116（净减 98 行）。删除 18 行同步 import 与约 60 行运行时合并逻辑；`zh`/`en` 静态引入，其余 12 种动态 `import()` |
| `package.json` | +3 行。新增 `predev` / `prebuild` / `i18n:bundle` |

### 2.3 关键约束：合并顺序

这是本次改动最容易出错的地方。旧代码有两套不同的合并逻辑，顺序必须逐字对齐，否则翻译回退语义会变：

**`zh` / `en`（旧 `resources` 块）**

```
base → site → siteCore → page → highFrequency → journeyGap → legalPage
→ appMarket → sharedSubscription → sourceLocale → longTail → pageGap
→ subDistributor → affiliate → apiDocs → nodeStatus
→ baiTheme(ge) → chatConsole(ge) → tokensGuide(ge)
```

**其余 12 种（旧 `localeBackend.read`）**

```
siteTranslations.en → base → site → siteCore → page → highFrequency
→ journeyGap → legalPage → appMarket → sharedSubscription(ge)
→ sourceLocale → longTail → pageGap → subDistributor
→ affiliate(ge) → apiDocs(ge) → nodeStatus(ge)
→ baiTheme(ge) → chatConsole(ge) → tokensGuide(ge)
```

两处差异需特别注意：

- 非中英语言**最前面多垫一层 `siteTranslations.en`** 作为英文兜底
- `sharedSubscription`、`affiliate`、`apiDocs`、`nodeStatus`、`baiTheme`、`chatConsole`、`tokensGuide` 使用 `ge()`（缺失时取英文），其余用 `g()`（缺失即为空）

### 2.4 等价性验证

仅对比文件大小不足以证明行为一致，因此做了逐语言**深度比对**：把「新生成的 bundle」与「旧代码运行时合并的实际结果」按 key 排序后序列化，逐条比较。

结果：14 种语言 **缺失 0 / 多余 0 / 值变化 0**，语义完全等价。

---

## 三、滚动显现

### 3.1 实现

**新增** `src/lib/reveal.js`（44 行）。

核心机制：`IntersectionObserver` 观察根容器内所有 `[data-reveal]` 元素，进入视口时添加 `is-in` 类并立即 `unobserve`（一次性，回滚不再重播）。

三个设计决策：

1. **`reveal-ready` 类只在 `useEffect` 内添加**——没有 JS 或尚未 hydrate 时元素不会被隐藏。宁可没有动画，也不能白屏。
2. **系统开启「减弱动效」时直接全部显示**，不创建观察器。
3. **错落延迟用行内 `--reveal-delay` 变量**，不用 `nth-child`，避免 DOM 顺序变化导致延迟错位。

### 3.2 接入点

| 页面 | 元素数 | 错落节奏 |
|---|---|---|
| `themes/bai/Home.jsx` | 11 | 眉题 0 → 标题 +60ms → 分隔线 +120ms；三张卡片 `i*90ms`；愿景区两行 0 / +120ms；收尾三处 0 / +80ms / +160ms |
| `pages/Download.jsx` | 7 | 三条特性 `i*70ms`；三张步骤卡 `i*90ms`；底部区域无延迟 |

### 3.3 样式

`bai.css` +52 行，`download.css` +17 行。

`download.css` 这 17 行解决了一个隐蔽问题：通用规则 `.reveal-ready [data-reveal]` 的 `transition` 会**整条覆盖** `.dl-step` 原有的边框与阴影过渡，导致第三张卡片悬停要等 180ms 才有反应。修法是加更具体的 `.reveal-ready .dl-step[data-reveal]`，把四种过渡合并声明，让延迟只挂在 `opacity` / `transform` 上。

---

## 四、首屏动画

纯 CSS 实现，位于 `styles/bai.css`：

| 元素 | 动画 | 参数 |
|---|---|---|
| `.bai-hero__title` | `bai-hero-fade` | 0.5s 淡入 |
| `.bai-hero__foot` | `bai-hero-rise` | 0.6s 上浮 8px，延迟 0.25s |

两处刻意的取舍：

1. **标题只做 `opacity`，不加 `transform`**——避免与 wordmark 逐字母揭示效果互相干扰。
2. **不动 `.bai-search`（搜索框）**——它带有 `view-transition-name: wt-composer`，半透明的输入框会被「控制台 → 首页」的转场截图捕获，产生一次闪烁。

---

## 五、构建与部署改造

| 文件 | 变更 | 原因 |
|---|---|---|
| `scripts/deploy.mjs` | 改用 `mkdtempSync(tmpdir())` 生成临时 staging 目录，`--emptyOutDir=false`；新增 `--build-only` | 本机 safe-delete 钩子会中断 Vite 清空 `dist/`，而 `dist/` 又被 git 跟踪 |
| `scripts/sync-functions.mjs` | 支持命令行第一个参数指定目标目录 | 配合 staging 目录，把 `functions/` 复制进去 |
| `package.json` | 新增生命周期钩子 | `vite build` 不触发 npm 的 `prebuild`，故 `deploy.mjs` 内显式再跑一次 |

---

## 六、验证记录

### 6.1 多语言审计

```
Distributor i18n audit passed: 611 keys across 14 locales.
```

### 6.2 语言包等价性

逐语言深度比对，14 种语言全部通过（描述见 2.4）。

### 6.3 生产产物回归（24 项全通过）

针对真实构建产物运行，非开发服务器：

| 类别 | 用例 | 结果 |
|---|---|---|
| 动效 | 2 页面 × 2 视口 × 减弱动效开关 = 8 组 | 元素显现正常，滚动后 0 个卡住，无横向溢出，console 0 error |
| 语言 | 14 种 | `<html lang>` 全部正确（含 `zh-TW` / `pt-BR` 区域变体）、无 raw key 泄漏、`ar` 的 `dir=rtl` 正确 |
| 路由守卫 | 2 组 | `/create` → `/`；未登录 `/dashboard` → `/login` |

减弱动效模式下的关键断言：`reveal-ready` 类不应出现，且加载时视口内元素透明度必须为 1。

### 6.4 线上验证

部署后对 https://wetoken.lol 实测：

| 检查项 | 结果 |
|---|---|
| 首页 / `/download` | 200 / 200 |
| 线上入口 hash 与本地一致 | ✅ `index-DEr1JYBk.js` |
| 入口文件 MD5 | ✅ `675345bd…`，530083 字节，与本地字节级相同 |
| 12 种语言独立 chunk | ✅ 各自按需加载并返回 200 |
| 阿拉伯语 RTL | ✅ `dir=rtl`，无横向溢出 |
| `/api/dist/*` 代理 | ✅ `site/info`、`node-status`、`site/models` 均 200 |

---

## 七、已知事项

### 7.1 无障碍

所有动画仅使用 `opacity` 与 `transform`（不触发重排），并完整支持 `prefers-reduced-motion: reduce`：CSS 动画置为 `none`，滚动显现直接全部显示。

### 7.2 环境注意事项

本机设置了 `HTTP_PROXY=http://127.0.0.1:6634`，该代理传输 500 kB 以上文件会挂起。用 `curl` 检查线上大文件时需加 `--noproxy '*'`，否则会出现假性超时（`000`）。**这不是站点故障**，浏览器访问不受影响。

### 7.3 未处理项

- Vite 仍提示 `pdf`（501 kB）与 `xlsx`（429 kB）chunk 超过 500 kB 阈值。这两者本就是异步加载的独立模块，不影响首屏，属既有状态，本次未动。
- `dist/` 目录被 git 跟踪但内容不完整（仅 5 个文件），且新增 `.gitignore` 已忽略 `dist`。部署不依赖该目录，本次将其恢复为 HEAD 状态后未再改动。

---

## 八、回滚方式

按**从新到旧**的顺序撤销（顺序反了会因 `HANDOFF.md` 前后依赖产生冲突）：

```bash
# 1. 先撤销文档提交
git revert --no-commit e714195

# 2. 再撤销功能提交
git revert --no-commit fe19f28

git commit -m "revert: 回滚多语言分包与入场动效"
node scripts/deploy.mjs
```

注意事项：

- `fe19f28` 同时新增了 `scripts/build-i18n-bundles.mjs`、`src/lib/reveal.js` 与 14 个 `src/i18n/bundles/*.json`，revert 会一并删除。
- `package.json` 中的 `predev` / `prebuild` / `i18n:bundle` 三个脚本也会被移除，`deploy.mjs` 内对 `build-i18n-bundles.mjs` 的调用同样会被还原，因此**不需要**再手动跑 `i18n:bundle`。
- 回滚后 `src/i18n/index.js` 恢复为 18 个同步 `import` 的旧形式，主入口体积将回到 1.18 MB。

以上命令已于 2026-12-11 02:3x 在独立 worktree 中实测：两步 revert 均无冲突，新增文件被正确删除，`i18n/index.js` 恢复同步 import，`package.json` 钩子被移除。
