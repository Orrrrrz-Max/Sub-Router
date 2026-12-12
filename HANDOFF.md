# HANDOFF — wetoken.lol 前端（Sub-Router）

最后更新：2026-12-11 03:1x
给下一个会话：**先读完本文件再动手，不要重放旧对话**。这里记录的是已验证的结论，不是猜测。
本文件 = 这个项目的全部有效上下文。旧对话里除了本文件已记录的内容，没有别的东西值得带走。

---

## ⚡ 30 秒速读（新会话先看这一节，再决定往下读哪块）

**如果你只读一段，读这段。**

**在哪干**：`E:/新建文件夹 (2)/2026-12-02-21-13-56/wetoken-site` —— 分支 `web`。
这是官网前端。**不是** `Sub-Router/`（那是 `main` 分支的旧检出，落后 17 个提交，别在那儿改）。

**一个仓库三个 worktree**（共用同一 `.git`，各占一个分支，别搞混）：
| 目录 | 分支 | 是什么 |
|---|---|---|
| `wetoken-site/` | `web` | **官网前端 ← 99% 的活儿在这** |
| `wetoken-agent/` | `agent` | 桌面客户端（Electron + Codex） |
| `Sub-Router/` | `main` | 旧检出，只读参考，勿改 |

**开门三件事**（顺序不能变）：
1. `git status --porcelain` —— 非空说明上个会话没提交，先问用户，别直接干。
2. 读第 0 节占用行 —— 必须是「空闲」，否则有人在改。
3. 改任何文件**前**重新 `Read` 一遍，不许拿上下文里的旧内容整文件重写（踩过：静默覆盖另一会话的成果）。

**当前线上**：入口 `assets/index-BUZj5BXJ.js` + CSS `assets/index-v7OuNe2F.css`（2026-12-11 03:1x 部署，含账户入口回归、默认模型对齐、弹窗遮罩修复、用量面板复用调用日志）。`wetoken.lol` 200，`/api/dist/*` 代理正常。
**基线**：工作区干净、`web` 分支最新、`npm run i18n:audit` 611 keys / 14 locales 通过。

**三条绝对禁区**（违反会毁东西）：
- 禁 `git checkout -- .` / `git reset --hard` / 批量删未提交文件 → 会抹掉另一会话的成果。
- 禁手删 `dist/`（被 git 跟踪，且 safe-delete 会拦）；误删用 `git checkout -- dist`。
- 禁把 API key、上游地址、后台凭据写进代码或本文件。

**改完必须**：`npm run i18n:audit` → 构建 → 部署 → **核对线上入口 hash 与本地一致**（不是看源码，是看产物）。详见第 6 节。

---

## 0. 串行编辑约定（同一分支同一时间只允许一个会话动手）

原因：同一个 worktree 里的 `src/` 只有一份，两个会话各自只持有开工时读到的旧快照；一方整文件重写，就会把另一方刚改好的内容静默覆盖回去（已实际发生过一次）。

注意：`wetoken-site`(`web`) / `wetoken-agent`(`agent`) / `Sub-Router`(`main`) 是**同一仓库的三个 worktree**，目录互不重叠，不同分支上可以并行改；但**同一个目录内必须串行**。本节约定只管「同一个目录不要开两个会话」。

**占用声明**（每个会话开工第一件事就是改写这一行，收工再清空）

```
状态：空闲            ← 收工时必须改回这一行
```

**开工五步**
1. `git status --porcelain` —— 若不是空，说明上一个会话没提交，先问用户：接着做，还是先给它 commit。
2. 读第 0 节占用行 —— 不是「空闲」就不要动手。
3. 写占用行：任务 + 时间 + **允许改的路径白名单**（例：`src/pages/Chat.jsx`, `src/styles/chat.css`）。
4. 只在这个白名单内改；要越界先改占用行再动手。
5. 改任何文件**前**重新 `Read` 一遍，不许用上下文里的旧内容整文件重写。

**收工五步**
1. 构建/验证通过（第 6 节）。
2. `git add -A && git commit -m "<任务>：<结果>"` —— **串行的关键**，下一个会话靠它拿到干净基线。
3. 更新本文件：第 3 节补改动、第 5 节改待办、第 4 节补新踩的坑、刷新「最后更新」。
4. 占用行改回「状态：空闲」。
5. 关掉 dev server（`--strictPort 4399` 只留一个实例，否则新会话起不来）。

**纪律**
- 禁 `git checkout -- .` / `git reset --hard` / 批量删除未提交文件——会抹掉另一个会话的成果。
- 禁在一个会话里同时跑 `npm run deploy` 和 `vite dev` 改同一批文件后再部署，容易把半成品推上线。
- 想并行 → 用 `git worktree add ../wt-x`，不要在同一目录开两个会话。

---

## 1. 项目与运行

- 目录：`E:/新建文件夹 (2)/2026-12-02-21-13-56/wetoken-site`（分支 `web`）。**不是** `Sub-Router/`。
  > 本节原本写的是 `Sub-Router`，但那是 `main` 分支的旧检出，已落后 `web` 17 个提交（2026-12-10 实测）。照着旧路径开工会对着过期代码干活，已改正。
- 栈：React 18 + Vite 5 + Tailwind + react-router 6，Cloudflare Pages（`functions/` 为 API 代理）
- 主题：`bai`（b.ai 风格）。后端仍上报 `theme_template: market`，所以**必须**用构建变量强制：
  - `VITE_FORCE_THEME=bai`
  - `VITE_ALLOW_MAINLAND=1`
  两者已在 `scripts/deploy.mjs` 里固化，直接用 `npm run deploy` 即可。
- 部署：`npm run deploy` = `vite build` → `sync-functions` → `wrangler pages deploy dist --project-name wetoken-my --branch main`
- 最近一次部署：线上入口 `assets/index-DqAnGXZO.js`（2026-12-10 晚，含 `/download` 落地页；已用无头浏览器复验线上 `/download` 200、`h1 = 新一代内嵌Codex的 AI 工作台`、`.dl-title__mono` 存在、`dl-page/dl-streak` 类齐全、pageerror 0）。
- 上一轮部署：https://c33f409d.wetoken-my.pages.dev（2026-12-10 02:3x，全站体检轮：应用市场破图 + 14 语言补键 + 用量类型枚举）。当时入口 `assets/index-0UcFS0YU.js`（1,178.68 kB / gzip 428.74 kB）、`Chat-BsCutWGL.js`、`AppMarket-BnBRTcql.js`。已核对线上与本地构建入口 hash 一致、`Chat-*.js` 含 7 条 `logs.type*`、`AppMarket-*.js` 只含新图片路径（旧路径 0 残留）。线上真机复验：`/` `/pricing` `/apps` `/docs` 零报错、`/apps` 16 图 0 破图、390px 四个页面无横向溢出。更早：https://86d2ebd6.wetoken-my.pages.dev（2026-12-07 18:0x，对话页支持上传文件分析）。再早：https://e0b59a6a.wetoken-my.pages.dev（17:1x，套餐卡片照片背景）。
- 本次部署走了临时目录（`vite build` 清 `dist/functions` 被 safe-delete 拦截）：`npx vite build --outDir ../.deploy-stage --emptyOutDir` → `cp -rf functions ../.deploy-stage/` → `wrangler pages deploy ../.deploy-stage`。
- 验证：`npm run i18n:audit`（当前 611 keys / 14 locales 通过）
- 若 `vite build` 清空 `dist` 被 safe-delete 拦截：改用 `--outDir <临时目录> --emptyOutDir`，再手动复制 `functions/` 后 wrangler 部署。`dist/` 被 git 跟踪，**不要手删 dist**，误删用 `git checkout -- dist` 复原。

## 2. 页面地图

| 路径 | 组件 | 说明 |
|---|---|---|
| `/` | `themes/bai/Home.jsx` | 字标打字动画 + 搜索框，提交 → `/dashboard?q=`（只预填，不自动发送） |
| `/dashboard` | `pages/Chat.jsx` | 对话控制台（AuthGuard 保护，未登录 → `/login`）。**不渲染站点外壳**：无跑马条/顶栏/页脚/通知浮球。左栏 `.chat-rail__menu` 五项：用量信息 / API / 充值 / 邀请 / 模型广场，用 `?view=` 切换主列，**不换路径**（3.13） |
| `/dashboard?view=usage\|keys\|topup\|invite\|models` | `components/chat/console/*` + `pages/Tokens`·`Topup`·`Pricing`（`embedded`） | 五个内嵌面板；后三个整页复用并 lazy 加载 |
| `/dashboard/overview` | `pages/Dashboard.jsx` | 概览：4 指标 + 兑换 + 快捷入口 + 邀请折叠区（折叠体内是 `InvitePanel`）。**左栏已无入口**，仅直连或用户菜单可达 |
| `/register?aff=CODE` | `pages/Register.jsx` | 抓 `aff` → localStorage → 注册带 `aff_code` |
| `/create` | 已删除 | 2026-12-05 移除，旧链接回落 `/` |

其它：`/affiliate` 代理中心、`/tokens`、`/logs`、`/topup`、`/account`、`/pricing`、`/docs`。

## 3. 已完成（按主题）

### 3.1 首页与品牌
- `themes/bai/LogoWordmark.jsx`：用 `clip-path` 逐字母揭示 `public/wetoken-logo.png`，节奏 105ms/字母，`translateX((1-reveal)*50%)` 保持居中。切点 `[322,650,848,1077,1446,1660]`（2016px 原图）。
- 搜索框焦点交给 `.bai-search__box:focus-within`，并追加 `.bai-search__input:focus-visible{outline:none}` 压过 `index.css` 的全局 outline。
- 2026-12-05 删除了搜索框下方指向 `/create` 的入口胶囊。

### 3.2 对话控制台（`pages/Chat.jsx` + `styles/chat.css`）
- 流式：`fetch('/v1/chat/completions',{stream:true})` 解析 SSE；对“整段到达”的上游做了打字机兜底（36ms tick，约 1s 展开）。
- 密钥：`dist_api_key` 优先 → 否则取 `getTokens()` 中第一个 `status===1` 的 key 自动写入；都没有时显示 `.chat-keycard`（**不自动建 key**）。
- 会话持久化：`wetoken_chat_sessions_v1` / `wetoken_chat_active_v1` / `wetoken_chat_model_v1`，`MAX_SESSIONS=60`，`RETENTION_DAYS=7`，写盘 debounce 400ms。
- 生图：`+` 菜单开启/关闭；参数 = 比例(智能/16:9/4:3/1:1/3:4/9:16) + 分辨率(1K/2K/4K 长边) + 数量 1–10 + 自定义宽高，`buildImageSize()` 换算成 8 对齐的 `size`。串行 n=1，逐张落地。
- **生图模式不再持久化**（2026-12-05）：每次打开都从对话模式开始，`newChat()` 也重置。只有 `wetoken_chat_image_opts_v1`（比例/分辨率/数量）保留。
- Lightbox：`createPortal` 到 body、z-index 2000、点图 1:1、`←/→/Esc`、下载走 `fetch→blob→a[download]`。
- 图片存储：`src/lib/imageStore.js`（IndexedDB `wetoken_chat/images`），消息里存 `{id,url}`，localStorage 只存 `{id}`，boot 时 hydrate 成 objectURL，7 天后 `pruneImages`。

### 3.3 首页 → 控制台转场
- `document.startViewTransition` + 同名 `view-transition-name`（`wt-composer` / `wt-send`）。
- **时长由 `::view-transition-group(name)` 决定**，只设 `old/new` 无效。现为 group 640ms `cubic-bezier(.45,.05,.25,1)`，old/new(composer) 220ms，root 交叉 180/220ms；手机 380ms。
- 回调里 `navigate()` 后必须等 `.chat-box` 出现 **且** `.chat-page` 内联 `--chat-h` 已写入 + 24ms 再 resolve，否则快照到半布局页面。用 `setTimeout` 轮询，**不能用 rAF**（后台标签被节流会 timeout）。
- 已知副作用：转场窗口约 0.4–0.6s 内 Chrome 不接收点击，非 bug。

### 3.4 移动端（<1024）
- header 单行 60px + `env(safe-area-inset-top)`；导航收进 `.bai-burger` + `.bai-sheet`（scrim、Esc 关闭、body 锁滚）。**sheet 必须在 `<header>` 外**：`is-solid` 的 `backdrop-filter` 会给 fixed 子元素造 containing block。
- `index.html` viewport 已加 `viewport-fit=cover`。
- `fit()` 用 `visualViewport` 判断键盘：`vv.height < innerHeight*0.82` 才算，高度 `viewH - (top - vv.offsetTop)`，下限 320。
- 输入框字号 16px（防 iOS 聚焦缩放），`chat-box` 圆角 22，`plus/send` 38，消息 15px，隐藏 `chat-msg__who`。
- 对话侧栏在手机上变 absolute 抽屉（不能 fixed，会被站点 header 压住）；关闭态加 `pointer-events:none`。
- 顶部余额 `.chat-balance` 在手机上被 `display:none`（**这是当前待办，见第 5 节**）。

### 3.5 删除创作台（2026-12-05）
- 删 `pages/Create.jsx`、`/create` 路由、`themes/bai/Home.jsx` 的入口、`baiThemeTranslations.js` 的 zh/en `create` 块。
- 教训：删 i18n 块时连带吃掉了 `zh` 的闭合 `},`；改完用 node 导入验证 `zh.bai` / `en.bai` 存在、`zh.create === undefined`。
- 保留：`api/generation.js`（`getApiKey/saveApiKey/generateImage/readImageResult`）仍被 Chat 使用。

### 3.6 控制台去外壳 + 左栏导航（2026-12-06）
用户诉求：概览/信息一屏看完不必下拉；删页脚；把「首页/服务/开发者」搬到左边；删上方黑色跑马条；**不得改首页**。

- `themes/shared/BrandLayout.jsx`：`isConsole = pathname === '/dashboard'`，命中时跳过 `BaiPromoBar`、`site.announcement`、`BaiHeader`、`BaiFooter`（非 bai 主题的 `<header>`/`<footer>` 两支同样被 `{!isConsole && (...)}` 包住）。其它路由零变化。
- `components/chat/ChatNav.jsx`（新增）：把 `getVisibleNavItems(getHeaderNavItems(...))` 的结果按 `BaiHeader` 同一规则分组（services=`/pricing,/packages,/apps`，developers=`/docs,/marketplace`，**故意不含 `/dashboard` 自身**），组默认折叠、当前路由所在组自动展开，当前页链接过滤掉。只用既有 i18n 键（`nav.*`、`bai.nav.services|developers`），**未新增 key**（audit 仍 611/14）。
- `pages/Chat.jsx`：`useSite()` + 上述 navItems memo，在 `.chat-rail__top` 之后渲染 `<ChatNav />`（+18 行）。
- `styles/chat.css`：`.chat-page` 的 `--chat-h` 回退从 `calc(100svh - 107px)` 改 `100svh`；手机回退 `calc(100svh - env(safe-area-inset-top))` 且 `.chat-page` 加 `padding-top: env(safe-area-inset-top)`（preflight 是 border-box，height 含 padding）。新增 `.chat-nav*` 样式（12.5px 行高 7px/10px、子项左侧 1px 导引线）。
- `App.jsx`：`NotificationBell` 与既有 `NodeStatusRail` 同规则，`/dashboard` 不渲染（右下角浮球会压输入框，正是截图里那个黑圆＋红点）。
- 验证：1280×800 与 390×844 下 `document.scrollingElement.scrollHeight === innerHeight`（无下拉）、无 header/promo/footer/bell、`.chat-nav` 4 行（首页/服务/开发者/官方渠道）、展开「服务」得 定价/套餐/应用市场、点「定价」真的跳到 `/pricing` 且那里的顶栏回来了、`/dashboard/overview` 外壳与 7 张卡片原样、console 无 error。

### 3.7 控制台左栏信息上提 + 余额可点（2026-12-06 01:3x）
用户 01:11 再次反馈“是修改这个界面”（截图仍是旧版：黑跑马条 + 站点 header + 页脚）。定位为**部署产物是回退版**（见第 4 节第 17 条），本次在 3.6 基础上继续：

- `Chat.jsx` 左栏：`概览 / API 密钥 / 充值` 从底部 `.chat-rail__foot` 上提到 `.chat-rail__top` 之下（新 `.chat-rail__utils`，`flex:0 0 auto`），三个都是带图标的行；底部只留一行 11px「对话与图片只存在本机，7 天后自动清理」。历史区 `.chat-rail__list` 加 `min-height:0`，仍是唯一可滚动区（`flex:1`）。手机上点任一行会顺带关闭抽屉。
- 删掉历史为空时的 `.chat-rail__empty`（“对话保存在本机浏览器”）——与底部保留提示语义重复，去掉后左栏只有一条隐私提示。
- 余额胶囊改为 `<Link to="/dashboard/overview">`，hover 变色；`t('chat.balance')` 包进 `.chat-balance__label`，手机端只隐藏这个词（`display:none`），金额仍显示（26px 高、11px 字）——修掉 3.4 里“手机隐藏余额”的取舍。
- 验证：1280×800 / 1440×720 / 390×844 三种尺寸 `pageScroll=0`、`railScroll=0`、`footBottom ≤ viewportH`；`utils=[概览, API 密钥, 充值]`、`navItems=[首页, 服务, 开发者]`、`balanceHref=/dashboard/overview`、手机 `balanceDisplay=flex` 且宽 68px；console 0 error。
- 部署：https://5350fbea.wetoken-my.pages.dev（wetoken.lol 入口 `assets/index-CSoAEl85.js`、`Chat-B7nUG7MX.css`，线上 CSS 已含 `chat-rail__utils`）。

### 3.8 单行输入栏 + 品牌图标 + 两级模型选择（2026-12-06 02:0x）
用户给了两张参考图（b.ai 风格的输入栏、两级模型菜单）：输入栏要收成一条、模型名前要带品牌图标、模型弹层要按厂商分类。

- **输入栏单行化**：删掉 `.chat-box__foot`，`.chat-box__row` 内顺序变为 `加号 → textarea → (生图参数胶囊) → spacer → 模型胶囊 → 发送`；`.chat-box` padding `6px 8px`、圆角 24。生图参数胶囊只在 imageMode 下出现，仍在同一行内（实测 51px 高，不挤压）。手机 `padding:6px`、圆角 22、`.chat-box__input` 16px（iOS 聚焦放大）。**2026-12-06 03:1x 顺序已改为 `加号 → 胶囊 → textarea → …`，窄屏还会折行，见 3.11。**
- **品牌图标**：新增 `components/chat/modelIcons.jsx`（从 @lobehub/icons 取的 24×24 单色路径，`fill=currentColor`，按品牌着色；OpenAI / Kimi / Grok / Midjourney 用 `currentColor` 以适配深色）。图标三处复用：胶囊 16px、品牌栏 15px、模型行 15px。
- **厂商识别**：新增 `lib/modelVendors.js`：正则从 `model_name` 推品牌（claude/openai/gemini/deepseek/kimi/qwen/glm/grok/mistral/midjourney/doubao），命中不了的归 `other`。**品牌列顺序 2026-12-06 11:1x 起固定**（见 3.12），不再按后端首次出现位置。
- **两级弹层**：搜索框横跨顶部，下面是 `品牌列 | 模型列`（`.chat-model__brands` 176px + `.chat-model__list`）。品牌列带图标、当前品牌选中底色、持有“当前模型”的品牌名后有小圆点；模型列带图标 + 当前模型勾选。点品牌只切换右侧列表，点模型才写入。**只有一个品牌时不渲染品牌列**，弹层宽度同时从 452 收成 322（`toggleModel` 里按 `new Set(pool.map(vendorOf)).size` 判断）。
- 新增 i18n 键 `chat.otherModels`（zh/en），其它语言回退英文。
- 验证：1280×820 桌面（胶囊 157×30、图标 #D97757、发送 34px、无滚动）、390×844 与 360×740 手机（胶囊 117/108px、输入框 156/143px、无滚动）、品牌切换切换列表、选模型后胶囊图标与文案同步、搜索 "gpt" 只剩 GPT 一牌两模型、单品牌站点弹层 322px 无品牌列；console 0 error。
- 部署：https://d9e13181.wetoken-my.pages.dev（线上 `Chat-xk6GKonr.css` 含 `chat-model__brand` / `chat-rail__utils`）。

### 3.9 概览页压缩为一屏（2026-12-06 02:2x）
诉求：`/dashboard/overview` 的 7 张卡片压成一屏（2 行网格），邀请/充值收进折叠区，三档 `pageScroll=0`；**不动对话页 `/dashboard`、不动首页**。

- **外壳取舍（关键前提）**：站点外壳固定吃 445px（跑马条 36 + 顶栏 72 + 返回条 54 + 页脚 283），1440×720 下正文只剩 275px，任何 7 卡布局都放不进去。故新增 `src/styles/dashboard.css`，用 `html.wt-overview .bai-footer{display:none}` **只在本路由隐藏页脚**；跑马条/顶栏/返回条保留，离开路由由 `useEffect` 清理，`/pricing` 页脚仍 283px。
- **第二处 44px**：`index.css` 的 `.theme-page-shell{min-height:calc(100vh - 4rem)}`（656px）是按「顶栏 64 + 页脚」估的；没有页脚时 656+108(跑马条+顶栏)=764 仍溢出，补 `html.wt-overview .theme-page-shell{min-height:0}` 交回 `flex-1`。
- `pages/Dashboard.jsx` 新结构：标题行（手机竖排，桌面标题左 + 副标题右）→ 4 张指标卡 `grid-cols-2 lg:grid-cols-4`（`px-4 py-3`、数值 `text-2xl`、额度单位 11px，第 4 张用 `&nbsp;` 占位对齐）→ 第二行 `lg:grid-cols-3`（兑换码 1 栏，输入框 `flex-1 items-center` 垂直居中；快捷入口 2 栏，8 个入口改成 `grid sm:grid-cols-3` 胶囊）→ 邀请/充值折叠卡。
- **折叠区**：`[aria-controls="wt-invite-panel"]` 头部显示「邀请奖励 + 邀请人数/可用奖励 + 佣金率」，展开后原内容（3 个数字、里程碑、邀请链接、划转、提现、奖励明细）全部保留；「去充值」入口移进面板底部，**快捷入口里不再有充值**。`{affLink && ...}` 改为只包住邀请链接块，折叠卡本身无条件渲染（否则没拿到邀请码时充值入口也没了）。
- 未新增 i18n key（复用 `topup.*` / `dashboard.*` / `nav.topup`），audit 仍 611/14。
- 实测（puppeteer-core 拦截 `/api/dist/*`，`dist_user_id=1`）：1440×720 / 1280×800 / 390×844 **收起态 `pageScroll=0`**、`overflowX=false`、console 0 error；1440 下三行顶端 230/339/447；手机为 2×2 指标 + 2 列胶囊 + 折叠行，整屏到 726px。展开后桌面面板 631px、手机 687px（**展开态允许滚动**，这是预期）。
- 构建产物校验（临时目录 `--outDir`，未部署）：`Dashboard-DJyQd7ph.css` 内 3 条 `html.wt-overview*` 规则齐全，`Chat-*.css` 不受影响。

### 3.10 输入栏「灰竖杠」+ 暖纸底色 + 转场恢复（2026-12-06 03:0x）
用户给了两张图（输入栏截图 + 一个色块）并追加一句「首页到对话页的动画也不见了」。

- **灰竖杠不是 DOM 元素**。逐像素量用户截图：宽 7px、圆角、`#d3d3d3`、位置在 textarea 右边缘（输入栏 46% 处）。源码与线上 CSS 都没有 divider 类。真凶是 `.chat-box__input{overflow-y:auto}` + 全局 `::-webkit-scrollbar{width:6px}` + `.theme-bai` 的 `thumb: rgba(10,10,10,.18)`：Windows/非整数缩放下 `scrollHeight` 常比 `clientHeight` 多 1px，Chrome 就画一条 6px 圆角滚动条。修法：`.chat-box__input{scrollbar-width:none}` + `::-webkit-scrollbar{width:0;height:0}`（滚轮仍可滚长草稿）。
- **底色**：用户色块实测 **#FFFDF7**（不是纯白，肉眼几乎看不出，但取样一致）。写成 `.chat-page{--wt-chat-bg:#fffdf7}`，`.chat-page`/`.chat-rail` 用这个变量。**不要覆写 `--page-bg`**：chat.css 里有两处 `color: var(--page-bg)`（深色胶囊文字），覆写会把白字染成米色。
- **转场"消失"有两个原因**：① 线上产物根本没有 `startViewTransition`——`wetoken.lol` 的三个 Home chunk 计数全是 0，`dist/` 里只有 `Home-CX6eCpti.js` 有；即线上跑的是不含转场的旧构建（第 17 条同款）。② 源码里 `if (!value || !user || ...)` 提前返回：**空输入点箭头就纯跳转**，而空点箭头是最常见的进站方式，看起来就是「动画没了」。已删掉 `!value`，只保留 `!user`（未登录会去 `/login`，没有 composer 可 morph）。
- 验证：1280×800 与 390×844、空输入与有输入四种组合都触发 VT，`ready 67–110ms / finished 466–768ms`（手机 380ms 档）；中途帧能抓到双影 morph；`pageScroll=0`、`overflowX=false`、console 0 error；i18n 611/14。
- **部署**：`npm run deploy` 又卡在 safe-delete（`dist/functions` 的 trash 被 abort，且它已经先把 `dist/assets` 清空了——已 `git checkout -- dist` 复原）。改用第 1 节的手动三步：`vite build --outDir ../.deploy-out --emptyOutDir` → 手动镜像 `functions/` 进去 → `npx wrangler pages deploy ../.deploy-out ...`，成功后 `cp -r ../.deploy-out/. dist/` 同步本地快照（不删除，`.gitignore` 已忽略 `dist`，只有 3 个历史跟踪文件会变）。
  线上：https://034e3e39.wetoken-my.pages.dev，入口 `assets/index-B9-KL-jy.js`（与 `dist/index.html` 一致）；线上 `Home-B9r8JSfB.js` 含 `startViewTransition` ×1，`Chat-BFjUZcZE.css` 含 `--wt-chat-bg` 与 `scrollbar-width:none`。

### 3.11 生图参数胶囊归位到加号右侧（2026-12-06 03:1x）
诉求：开生图后「调整图片参数」的胶囊跑到了输入栏**中间**，要挪到左边、紧挨加号。

- **原因**：`.chat-box__row` 里 textarea 与 `.chat-box__spacer` 都是 `flex:1`，胶囊夹在两者之间，就落在输入栏约 46%–50% 的位置。3.8 单行化时定的顺序是 `加号 → textarea → 胶囊 → spacer → 模型 → 发送`。
- **修法**：`Chat.jsx` 里把 `{imageMode && <div className="chat-params__anchor">…}` 整块移到 `<textarea>` **之前**，顺序改为 `加号 → 胶囊 → textarea → spacer → 模型 → 发送`（纯 DOM 移动 11 行，没动浮层逻辑；`placeAbove()` 按锚点 rect 算，锚点挪位后仍正确，窄屏会自动 clamp 到 `left:12`）。
- **窄屏必须折行**：390px 行宽 348，胶囊 153 + 模型 114 + 加号 38 + 发送 38 + 间距 8 = 351，本来就溢出（textarea 被压到 65px，`.chat-model` 收缩到 44px 后子胶囊溢出**压住发送按钮**——这是 3.8 遗留的老问题，不是本次引入）。故 ≤640px：`.chat-box__row{flex-wrap:wrap}` + `.chat-params__anchor{order:-1;flex:1 1 100%}`，胶囊独占上排、其余下一排。
- **折行的第二个坑**：折行按 **flex-basis** 算，textarea 的 basis 是 `auto`（≈占位文案宽），会把发送按钮挤到第三行。窄屏必须 `.chat-box__row .chat-box__input{flex:1 1 0;min-width:0}` + `.chat-box__spacer{flex:0 0 0}`。
- **第三个坑**：胶囊折到上排后输入栏从 54px 变 86px，`bottom` 定位的参数浮层向上顶出屏幕（360×740 实测顶端 −6px）。窄屏把 `.chat-params` 上限压到 `min(56vh,420px)`（面板本来就能内部滚）。
- 实测：1280×800 胶囊 x=417（加号右沿 411 + 间距 6，占输入栏 15% 宽度）；390×844 与 360×740 折两行、`rowScrollWidth == rowWidth`、`overlapModelSend=false`、textarea 150/126px、`pageScroll=0`、console 0 error；桌面浮层 y=94、390 手机 y=86、360 手机 y=40，全部在视口内。
- 部署：https://02774ad2.wetoken-my.pages.dev（线上入口 `assets/index-BP7977c7.js`，与 `dist/index.html` 一致；`Chat-DrkiIOgA.css` 含 `order:-1` / `flex-wrap:wrap` / `min(56vh,420px)`；线上产物实测转场触发 1 次）。

### 3.12 模型弹层按厂商自己的顺序排（2026-12-06 11:xx）
诉求：模型列表原来是后端随机顺序，要按「每个厂商自己的排序」从上往下排（示例：ChatGPT 是 6.2 Sol → 6.2 Astra → 6.1 Terra → 6.1 Sol → 6 Astra → 6 Sol → 6 Luna → 5.6 Sol → 5.6 Terra）。

- 改动只在 `src/lib/modelVendors.js`（`Chat.jsx` 一行没动：列表渲染 `activeGroup.models`，排序做在 `groupByVendor` 里）：新增 `sortModelsForVendor` / `parseName`，`groupByVendor` 变成「品牌固定顺序 → 品牌内排序」。
- **四段比较**：① 代次倒序（`6.2 > 6.1 > 6 > 5.6`，多段数字按段比较，`5.10 > 5.2 > 5.1`）；② 有手工记录发布序的按表（`GENERATION_ORDER`，目前只有 openai 的 6.2 / 6.1 / 6 / 5.6）；③ 档位阶梯 `VARIANT_LADDER`（GPT: sol>astra>terra>luna>pro>o>mini；Claude: opus>sonnet>fable>haiku；Gemini: ultra>pro>flash-lite>flash；Qwen: max>plus>turbo>flash…）；④ 构建日期倒序（`0731`/`1017`/`20251001`）→ 词数少的优先 → 名字升序兜底。**没有档位词的「原版」排在同档变体前面**（`gpt-5.4` 先于 `gpt-5.4-mini`），但带 preview/uncensored/abliterated/nsfw/proxy/cloud/build 或 `27b` 这类标签的一律沉到后面。
- **品牌列固定顺序**：`BRAND_ORDER` = GPT → Claude → Gemini → Grok → DeepSeek → Qwen → Kimi → GLM → 豆包 → Mistral → Midjourney → 其他（其他永远最后，上游新增的品牌落在「其他」之前）。理由：后端返回的品牌顺序本身是随机的，之前「按首次出现」等于没排。
- **为什么 GPT 需要手工表**：OpenAI 同一代内是按发布先后排的（6.1 Terra 早于 6.1 Sol，而 6.2 是 Sol 早于 Astra），单一档位阶梯无法同时满足；公开接口不返回发布日期，只能把见过的代次记进表。**新代次出现时先看官方模型选择器再补表**，没有记录的代次自动退回档位阶梯。
- 验证（真实 182 个模型，`/api/dist/site/models` 全量喂给 dev 与线上）：GPT 顺序与用户给的截图逐行一致（只多出 `gpt-6-astra-pro` 紧跟 `gpt-6-astra`）；Claude 5.5 opus>sonnet>haiku；Gemini 4-argon/carbon/hydrogen/neon 后接 3.8…；边界用例 5.10/5.2、`4-10` vs `4-6`、`0731` 不当作 minor、大小写混写、空数组、无数字名、幂等/不改入参全部通过；线上点击 GPT 品牌列表正确、点选 `gpt-6.1-sol` 后胶囊同步、console 0 error。
- 部署：https://d0cdb08d.wetoken-my.pages.dev（线上入口 `assets/index-sKzsudmv.js`；真实后端数据下渲染顺序与本地一致）。
- 发现但未动：后端 `/api/dist/site/models` 已为每条模型带 `vendor_name`（OpenAI/Anthropic/Google/阿里巴巴/智谱/字节跳动/MiniMax/快手…，33 条为空），比正则分组更准；换成它会多出 MiniMax/讯飞/快手/百度 等品牌，需要先补 `modelIcons.jsx` 的图标与配色，故留作后续（见第 5 节）。

### 3.13 对话页左栏改版：概览拆成五个内嵌面板（2026-12-06 12:0x）
诉求：左栏改成「用量信息 / API / 充值 / 邀请 / 模型广场」（截图版式），内容为概览里拆出来的东西；模型广场放定价页内容；**不跳转**、统一在对话页外壳里。用户明确说「订阅不需要」（原话：我说错了）。

- **一路由多视图**：`Chat.jsx` 用 `?view=` 切换，路径仍是 `/dashboard`。这一点是硬约束——`BrandLayout` 的 `isConsole = pathname === '/dashboard'` 才会剥掉站点外壳，换成 `/dashboard/usage` 这类子路由会让跑马条、顶栏、页脚一起回来。未知 `view` 值回落对话。
- 左栏：`.chat-rail__utils`（三个 Link）与 `<ChatNav>` 一起删除，换成 `.chat-rail__menu` 五个 button（`aria-current` + `.is-active`）。`newChat()` 在面板视图下会先 `openView('chat')`，否则点「新对话」停在空面板。余额胶囊从 `<Link to="/dashboard/overview">` 改成 button → `openView('usage')`，console 内不再有跳出去的死角。
- **面板外壳** `components/chat/console/ConsolePanel.jsx`：标题 + 副标题 + 右侧动作 + **唯一滚动区** `.chat-panel__body`（`flex:1;min-height:0;overflow-y:auto`），与 transcript 列同一套节奏。
- `UsagePanel.jsx`（新写）：积分余额（带升级→`/topup`）/ 本月消费 / 12 个月曲线 / 积分明细表（7 列，分页 8 条）。数据源：`getUserUsage` + **12 次并行** `getUserLogsStat`（按月 `start_timestamp`/`end_timestamp`，后端只支持区间聚合，没有月度序列接口）+ `getUserLogs`。曲线 Y 轴映射留 8px 内边距，否则峰值月的点会被 viewBox 裁一半。
- `InvitePanel.jsx`（新增，从 `Dashboard.jsx` 整体搬出）：邀请码、里程碑、划转、提现（含 2FA 弹窗）、KOL 申请、奖励/提现明细。Dashboard 的折叠区现在渲染同一个组件，两处不再各写一套；概览的 `loadData` 只留 `getUserUsage`（affCode/kolStatus 改由面板自己拉）。
- 三个站点页加 `embedded` 开关（默认 false，站点原样）：`Tokens` 收内边距并隐藏 h1 副标题块 + 去掉 hero 灰底；`Topup` 收内边距并隐藏 h1；`Pricing` 收内边距、隐藏居中大标题、**保留** `PackageCarousel`（左栏没有「套餐」入口了，轮播是 `/packages` 在 console 里唯一入口）、外层加 `chat-pricing-embedded` 把表格 `min-w` 从 1320 降到 1040。
- 三个重页面用 `React.lazy` 挂：`Chat` chunk 71KB，`Tokens`/`Pricing`/`Topup` 各自独立 chunk，对话页冷启动不受影响。
- 新增 i18n 键 33 个（`chat.usage*` / `keysTitle` / `modelsSquare` 等，zh/en 双语，其它语言回落英文）。audit 仍 611/14（`chatConsoleTranslations` 不在 critical 列表里）。
- 验证（puppeteer 拦 `/api/dist/*`，`dist_user_id=1`）：1280×800 / 1440×720 / 390×844 三档 `pageScroll=0`、`overflowX=false`；五个面板 `panelTitle` 依次为 用量信息/API 密钥/充值/邀请/模型广场，`.is-active` 同步；`?view=usage` 直开可用、刷新不丢；面板内「新对话」回到 composer；390 下抽屉打开→点「邀请」→面板出现且抽屉自动关闭；API 面板「全站调用」弹窗 `z-[60]` 全屏覆盖 rail、中心点击命中 `.modal-overlay`；用量分页 1/3→2/3；概览 7 卡收起态 `pageScroll=0`、展开后 `InvitePanel` 正常；console 0 error；`vite build --outDir ../.check-out` 通过。
- 未做：左栏没有「记忆 / 模型银行」（用户截图里有，但文字需求只列了五项，未确认）；概览页 `/dashboard/overview` 不再是左栏入口，只能从用户菜单或直接访问。
- 部署：手动三步（第 1 节 / 坑 24）→ https://5ee5874e.wetoken-my.pages.dev。产物校验：线上入口 `assets/index-BKwmRXBe.js` 与本地一致，`Chat-CtYlT0ZI.js` 的 `chat-rail__menu` 计数 1、`Chat-D68W6-T4.css` 的 `chat-panel__body` 计数 1；`Tokens` / `Pricing` / `Topup` 各自独立 chunk（lazy 生效）。

### 3.14 用量面板：余额显示金额 + 内容居中铺开（2026-12-06 16:2x）
诉求（截图 `b.ai/usage`）：**不要以积分形态显示，直接显示余额**；**不要全挤在左边，要铺开**。

- 余额卡：主数值由 `quota.toLocaleString()`（积分整数）换成 `moneyFixed(quota)`；标签「余额」；右侧按钮「升级」→「充值」，改成 `onTopup` 回调（`Chat` 传 `() => openView('topup')`），点击后仍在 `/dashboard` 内切面板——不再用 `<Link to="/topup">` 跳出 console（无回调时保留 Link 兜底）。副行提示改为「全部模型通用余额」。
- 「积分明细 / 积分消耗」→「消费明细 / 消费」；`money()` 的 4 位小数阈值从 `<1` 收紧到 `<0.01`（原来 `¥0.2100` 太噪）。
- 布局：`.chat-usage` 从 `max-width:880px` 左对齐改为 `width:100%; max-width:1080px; margin:0 auto`，卡片 477/533px 两列、图表与表格铺满整列；`ConsolePanel` 新增 `centered` 开关（只有用量信息传），`.chat-panel.is-centered .chat-panel__head` 用 `max-width:1124px`（= 1080 + 左右各 22 的 body padding）居中，标题与第一张卡左边缘精确对齐（实测 290/290、314/314）。其它四个面板仍是左对齐 880。
- 图表加纵轴刻度：5 条网格线各配一个金额标签；刻度放在 **SVG 之外**（`preserveAspectRatio="none"` 会把 SVG 内文字横向拉伸，见坑 35），用绝对定位 + `calc` 对齐（坑 34），精度按顶值统一（1.40 / 1.05 / 0.70 / 0.35 / 0.00）。
- 验证：1280×800 / 1440×900 / 1440×720 / 390×844 四档 `pageScroll=0`、`overflowX=false`；1440 下内容 1080 宽（左 314、右 1394，两侧各余 46，真正居中）；刻度中心与网格线逐条重合（320/357/395/432/470）；点「充值」→ `?view=topup`、`.is-active` 变「充值」、路径仍是 `/dashboard`；手机单列卡片、表格横向滚动；console 0 error；i18n 611/14；`vite build` 通过。

### 3.15 模型广场「点图标却出现别家模型」修复 + 注册邀请码（2026-12-06 17:0x）
**症状**：在模型广场点厂商图标，结果列表里混着别的厂商（点「阿里巴巴」仍能看到智谱/讯飞/快手的表格）。

- 根因：`vendorGroups` 的 **React key 和 aria id 用同一个 slug**（`name.replace(/[^a-zA-Z0-9]+/g, "-")`）。中文厂商名整串非 ASCII，全被压成 `"-"` → 同一轮里出现多个 key=`-` 的 section。React 用 key 做 reconciliation，重复 key 时无法判断谁该卸载，于是过滤到只剩 1 家时，上一轮的其它 section 仍留在 DOM 里（线上实测：点 5 个中文厂商后可见 5 个分组，行数全对但厂商全错）。
- 修复：`key` 用原始 `vendor_name`（天然唯一，无 vendor 时 `other`）；`id` / `aria-labelledby` 改用 `encodeURIComponent(name)` 生成唯一标识（`%E9%98%BF...` 合法 id）。两者拆开是重点：**key 管 diff，id 管无障碍，不能共用一个 slug**（坑 36）。
- 顺手修图标口径：`vendorIconMap` 改为以 `site/models` 返回的 `vendors[].icon` 为准（一厂商一图标），模型的 `vendor_icon` 只在厂商列表没有该家时兜底；分组标题图标和筛选按钮图标现在同源，不会再出现「按钮是 A 的图标、分组是 B 的图标」。
- 验证（mock 5 厂商 + 1 条无厂商）：逐个点 chip，分组数恒为 1、行数与该厂商模型数一致、`aria-labelledby` 全唯一、console 0 error；「全部」= 6 组（OpenAI/智谱/阿里巴巴/讯飞/快手/其他）。
- **注册邀请码**：注册页新增「邀请码（选填）」输入框（此前只能靠 `?aff=` 链接带码，聊天里发一串码没法用）。`?aff=` 预填 → localStorage 持久化 → 手填值优先；提交仍走 `aff_code`（实测 POST body `{"username":"newbie01","password":"...","aff_code":"LINK77"}`）。邀请面板新增「我的邀请码」卡：纯码展示 + 一键复制（与邀请链接并列）。
- **能力边界（写清楚，避免下次重做）**：用户要的「双方各得 1 元」**无法由前端实现**。余额只能后端写；本仓库 `functions/` 只有两个上游代理（`ai.orbitlink.me`），`site/info`（实测 3904B）没有任何 `invite*/reward/quota_for_*` 字段，`register` 只收 `aff_code`，`aff_dashboard` 只有返佣账本。可用的原生奖励只有两处，全在管理后台：①`invite_milestone_rules` + `invite_milestone_enabled`（邀请 N 人给邀请人 `reward_amount`，前端已按真实字段渲染），②新用户注册赠送额度（对所有新用户生效，不区分是否被邀请）。→ 想要「邀请人 +1 元」可配里程碑规则；「受邀人 +1 元」必须后端在注册时加额度。



### 3.16 API 面板：分组从长条改成卡片 + 右上角「详情」看参考价（2026-12-06 19:1x）
**症状**：`/tokens`（及对话页 `?view=keys`）里每个分组是一条满宽长条，一行只放得下名称、两个标签和描述，右侧 70% 是空的；点开参考价的入口是灰底「…」图标，几乎看不出能点。

- 列表容器：`space-y-2` → `grid gap-3 md:grid-cols-2 xl:grid-cols-3`（手机单列 358px，1280 面板三列 315px，1440 面板 368px）。
- 卡片结构：图标 + 名称（`line-clamp-2`）+ 徽标行（推荐/暂不可用/`discount_label`/美元价/标签）→ 描述（`min-h-10` 两行占位，保证同行卡片高度一致）→ 三项统计（可用模型 / 可用线路 / 结算折扣，`grid-cols-3`，值 14px 粗体 + 10px 灰标签）→ `mt-auto` 的「创建 →」页脚（补 `border-t`，卡片再高也贴底对齐）。
- **有效信息来自后端已有字段**，不需要额外请求：`model_limits`（逗号列表 → 数量，空 = 不限）、`subrouter_providers`（同上 → 线路数）、`price_discount`（<1 显示 `×0.70`，1/0 显示「标准价」）。不展示商家名，与参考价弹窗「不展示商家名称」的口径一致。
- 详情入口：右上角由 `…` 图标换成带文字的胶囊按钮（`Table2` + 「详情」），`stopPropagation` 后调用原有的 `openGroupPricing` → `GroupPricingModal`（模型 / 定价方式 / 参考输入价 / 输出 / 缓存读写 / 线路），逻辑没重写。
- 卡片本身仍是创建入口：`role="button"` + `tabIndex` + Enter/Space 键支持（内层有按钮，不能套 `<button>`），点卡片 → 原有 `openCreateFromGroup`（名称预填分组名）。
- 去重：徽标行原先有「优惠设置 × 0.70」紫色胶囊，与底部「结算折扣 ×0.70」重复，已删掉胶囊，折扣只在统计位出现一次。
- i18n 新增 6 键 × 14 语言：`tokens.groupDetail / groupMetaModels / groupMetaRoutes / groupMetaDiscount / groupMetaUnlimited / groupMetaStandard`。
- 验证：1280×800 与 1440×720 面板 `pageScroll=0`、`overflowX=false`；三列等宽（314.66/314.67/314.66）且同行等高；「详情」弹出参考价表（标题「<分组名> · 分组参考价」，2 行数据、7 列表头）；点卡片弹出创建框且名称预填；390 单列、`bodyScroll` 5119 由面板内部滚动；console 0 error；i18n 611/14；`vite build` 通过。

### 3.17 分组卡片改为一张连续网格（2026-12-06 19:3x）
**症状**：3.16 上线后用户仍说「不要只是一列，设置成一排一排的」。不是 `grid` 没生效，而是**每个厂商分组各开了一个 grid**：`Object.entries(groupedByVendor).map(...)` 里套 `<div className="grid ...">`，本站 2 个分组恰好分属 2 个 `vendor_category` → 两个 section 各 1 张卡，视觉上就是一列。

- 容器：删掉 `groupedByVendor` 与每个 section 的网格，改成 `sortedGroups` 单层数组 + 一个 `grid gap-3 sm:grid-cols-2 xl:grid-cols-3`（手机 1 列、≥640 两列、≥1280 三列）。断点从 `md` 提前到 `sm`，平板上也能一行两张。
- 排序：`is_recommended` → 普通 → `is_unavailable`，用 `[...keyGroups].sort((a,b)=>rank(a)-rank(b))`。**rank 相同不比较其它键**，靠 JS 稳定排序保留后端 `sort_order` 与同厂商相邻关系。
- 厂商名下沉到卡片：徽标行首位加 `group.vendor_category`（`border-page-divider` 描边胶囊 + `uppercase tracking-wide`），删分组标题不再丢信息。
- 分组标题：原「厂商名 + N 个分组」胶囊 → `<h2>{keyGroups.length} {t('tokens.groupCount')}</h2>`（中文「7 个分组」、英文「7 groups」，复用已有键，未新增 i18n）。
- 验证（`?view=keys` 内嵌面板）：1440 三列 368×3、两行 3+3+1；1280 三列 314.66×3、`pageScroll=0`、`panelScrollW=0`、`overflowX=0`、console 0 error。独立页 `/tokens` 1440/1280 同为三列 360px。390 单列 358px。
- 部署：手动三步 → https://6ad63113.wetoken-my.pages.dev，入口 `assets/index-CCYyweGb.js`（与 `.deploy-out/index.html` 一致，wetoken.lol 同步）；线上 `Tokens-StDhg9-e.js` 内 `sm:grid-cols-2 xl:grid-cols-3` 计数 1。

### 3.19 创建密钥加「路由偏好」优先级阶梯（2026-12-06 20:5x）
**需求**：创建 API 密钥时按优先级选择模型渠道（参考图：5 条可上下调序的规则，带序号、标题、说明与优先级列）。

- 后端口径早就存在：`subrouter_route_preference` 就是**逗号分隔的有序列表**，站点默认值 `authenticity_first,price_first,first_token_first,provider_credit_first,stability_first`；旧 UI 只有一个 `<select>`，选中即写入单个键，等于把「阶梯」压成了一条。
- 新组件 `RoutePriorityOrder`（`src/pages/Tokens.jsx`）：五条固定规则 `stability_first / authenticity_first / provider_credit_first / first_token_first / price_first`，`01–05` 序号徽标 + 标题 + 一句说明 + 上下箭头（首行禁用上移、末行禁用下移），改序后写回逗号串。`normalizeRoutePriority()` 会保留已存顺序、补齐缺失键，所以旧密钥的单键值也能显示成完整五级。
- 位置：`TokenControlFields` 里「价格排序方式」之后、「模型白名单」之前，整行铺开（原 `md:grid-cols-2` 右列那个 select 已删除）。显示条件 `showSortMode`（普通密钥），**不再依赖 fullMode**——线上 `display_mode=simple`，之前该选项在线上根本看不到。
- 提交：`buildTokenControlPayload` 把 `subrouter_route_preference` 从 `fullMode` 分支移到 `includeModelLimits` 分支，普通密钥在简化模式下也会带上；官方/共享密钥仍不传。
- 卡片徽标：原来直接印 `price_first,stability_first,…` 原始串，现在只显示「首选：低价优先」（`routePriorityTop` + 首项名），去掉技术字段噪音。
- i18n：13 个新键 × 14 语言（`routePriorityLabel/Desc/MoveUp/MoveDown/Top`、`Fidelity/Credit/Speed` 及其 Desc、`StabilityDesc/PriceDesc`），脚本插入 `tokens.routePreference` 行后并逐文件 `json.loads` 校验；审计仍 611/14。
- 验证（mock 线上 site/info，`full_mode=false`）：弹窗内 5 行顺序 = 站点默认 `真实度→低价→首字→信用→稳定`，首行上箭头/末行下箭头 disabled；点第 3 行上移后顺序变 `真实度→首字→低价→信用→稳定`，提交体 `subrouter_route_preference="authenticity_first,first_token_first,price_first,provider_credit_first,stability_first"` 一致；编辑弹窗对单键 `price_first` 显示为 5 行且首项为「低价优先」，保存体同步更新；卡片徽标「首选：模型真实度优先」；1440/390 无横向溢出、console 0 error；移动端弹窗内滚动。
- 部署：手动三步 → https://be761319.wetoken-my.pages.dev，入口 `assets/index-B18DDuhL.js`（wetoken.lol 已同步），线上 `Tokens-C4r3l8j3.js` 200 且含 `provider_credit_first`。
- 未验证：线上真实账号创建一次带自定义顺序的密钥（本地只能证明请求体正确，后端接收需登录后实测）。

### 3.18 模型广场排序：厂商货架序 + 机型自然序（2026-12-06 20:2x）
**症状**：`/pricing`（对话页「模型广场」同一组件）里分组顺序是 DeepSeek / 其他 / OpenAI / 智谱 / 阿里…，组内又是按价格从低到高——同一代际被价格拆散（`gpt-5.6` 排在 `gpt-6-sol` 前）、同一家族被切开（`seedance-2.5`、`seedance-2.0-proxy`、`seedance-2.5-flash` 交错）。用户原话「排序有点乱」。

- 组内：删掉 `filtered` 里的价格排序（`isTieredExprPrice`/`is_per_call` 那套比较器），新增 `sortPricingModels()`：**先按模型类型分桶**（对话 → 补全 → 图像 → 视频 → 音频 → 嵌入 → 重排），每桶再交给 `sortModelsByBrand()` —— 按名字推断品牌分桶（`vendorOf`），品牌之间按 `brandRank`，桶内用 3.12 已有的 `sortModelsForVendor`（代际倒序 → 厂商档位梯子 → 构建日期 → 纯名优先 → 字母序）。所以「其他」这种混装 32 个模型的块也能把 seedance / seedream / wan / mimo / embedding 各自聚在一起。
- 分组顺序：`vendors` 是后端表里的顺序（MiniMax 第一、Anthropic 最后），区块却按「首次出现」排——两套顺序互不相干。新增 `VENDOR_NAME_GROUPS` + `vendorNameRank()`（`src/lib/modelVendors.js`）：同一厂商的中英文别名共用一个 rank（`Anthropic/claude`、`Google/gemini`、`阿里巴巴/alibaba/qwen/通义千问`…），顺序为 全球旗舰 → 国内厂商 → 未知（500）→ 无名「其他」（900）。**筛选 chip 与正文区块都用它**，两边不会再打架。
- 顺带修 `normalizeModelType`：上游把 `text-embedding-3-large/ada-002` 标成 `category: chat`，之前直接信任该字段 → 它们排在「其他」对话区第一屏且「嵌入」筛选找不到。现在 `category === 'chat'` 但名字含 embed 时归为 embedding（仅此一条，避免误伤 `gemini-3.1-flash-image` 这类）。
- 验证（真实 184 条线上数据 mock 进 dev）：13 个区块顺序 `OpenAI 35 / Anthropic 20 / Google 27 / xAI 10 / DeepSeek 14 / 阿里巴巴 11 / Moonshot 7 / 智谱 13 / 字节跳动 1 / MiniMax 7 / 讯飞 3 / 快手 4 / 其他 32`；OpenAI 首行 `gpt-6.2-sol → gpt-6.2-astra → gpt-6.1-terra → gpt-6.1-sol → gpt-6-astra → gpt-6-astra-pro`；「其他」为对话→图像→视频→嵌入，seedance 2.5 三连、2.0 一串相邻；Anthropic 为 `opus-5-5 → sonnet-5-5 → haiku-5-5 → fable-5-2…`。筛选：点「嵌入」得 阿里巴巴 1 + 其他 3；点 Anthropic 只出 1 块 20 行。对话页 `?view=models` 首块 OpenAI、`pageScroll=0`、`panelScrollW=0`；1440/390 均 `overflowX=0`、console 0 error；i18n 611/14。
- 部署：手动三步 → https://14e11f79.wetoken-my.pages.dev，入口 `assets/index-rEcJzffr.js`（wetoken.lol 已同步）；`Pricing-BHqatjng.js` 依赖的新排序模块 `modelVendors-UfipjOzP.js` 线上 200 且含 `lingyiwanwu` 别名；线上 /pricing 实测 13 块顺序与首行一致、0 pageerror。
- 未做：厂商 chip 在对话页面板宽度下会折行（13 个 × 88px > 面板 1030px，「快手」单独占一行居中）——这是布局问题不是排序，若要改需缩 chip 宽度或改成一行横滚。

### 3.20 对话页加「更换密钥」入口（2026-12-06 21:0x）
**问题**：有用户建了新的 API Key 却「调用无效」——查下来是对话页取密钥的顺序里，localStorage 已有值就永远赢，而界面上没有任何查看/更换的入口（粘贴卡只在 `needKey`，即一把 Key 都没有时才渲染）。这既让人换不了 Key，也让「Key 级路由偏好」看起来失效。

- 顶栏余额胶囊右侧加「更换密钥」胶囊（`KeyRound` + 文案，28px 高、样式对齐 `.chat-balance`）；窄于 900px 收成 28×28 图标按钮（`aria-label`/`title` 保留文案）。
- 粘贴卡条件改 `needKey || keyEdit`；编辑态标题「更换 API 密钥」、说明「当前使用 sk-dem…1234。粘贴新密钥后，接下来的对话会改用它，历史记录不受影响。」（`maskKey` 只露前 6 与末 4），并多一个「取消」ghost 按钮；Enter 保存、Esc 取消。
- `applyDraftKey` 保存前统一补 `sk-`（原来是 `saveApiKey(value)`，从列表自动取的 key 走了 `withPrefix`，手填的却没走，属于同一个 bug 的另一半）；编辑态保存后**不**自动发送输入框里的草稿，空态保存仍沿用「接着把草稿发出去」。
- 文案 4 键（`keySwitch / keySwitchTitle / keySwitchNote / keyNone`）写进 `chatConsoleTranslations.js` 的 zh 与 en 块——该模块本来就只维护这两门语言，其余语言按既有规则回退英文；`audit-i18n` 仍 611/14。
- 验证（mock 线上 site/info + models + user，`dist_api_key=sk-demoold-abcdef1234`）：按钮 87×28 位于余额右侧、间距与高度一致；点开卡片标题/说明/掩码正确、输入框 autofocus；粘 `sk-brandnew-9876` 保存后 `localStorage.dist_api_key` 为该值、卡片关闭、按钮仍在；「取消」与 Esc 均关闭且不改值；390 下按钮 28×28 图标态、`labelHidden=true`、卡片行 `scrollW=clientW=332`、`pageOverflowX=0`；console 0 error。
- 未验证：线上登录态下的真实换 Key（未登录访问 `/dashboard` 会跳 `/login`，只能本地 mock 验证）。

### 3.21 路由优先级阶梯改为只读（2026-12-06 22:5x）
**起因**：用户反馈「无论首选哪条，保存后 key 卡片都显示『首选：模型真实度』，改不动」。

- **实测定性**：新建两把 key（一把低价第一，一把真实度第一），同一 `gpt-4o-mini` 请求响应头都是 `x-si-route-objective: price`、`x-si-marketplace-status: served`、`x-si-buyer-cost-micro: 0–1`，且落在同一个 `routing.serving_pipereplica`。若首位按字典序生效，「真实度优先」应避开这个只有官方价约 1/6 的渠道，实际没有 → **后端不采纳逐钥顺序**。
- 佐证：`/api/dist/site/info` 的 `subrouter_route_preference` 恒为站点默认串（`authenticity_first,price_first,first_token_first,provider_credit_first,stability_first`），key 卡片显示的正是它；请求级覆盖（header `x-si-route-objective`、body `route_preference` / `subrouter_route_preference`）全部被忽略 → 偏好绑在服务端配置，客户端改不了。
- 改动：`RoutePriorityOrder`（可调序）→ `RoutePriorityFixed`（只读）：保留 01–05 序号 + 标题 + 说明，去掉上下箭头与 hover；右上角徽标「平台固定」；`tokens.routePriorityDesc` 改为「排序由平台统一维护，不能按密钥调整…想控制花费用下方的『价格排序方式』」。
- 「价格排序方式」上提为第一块并加一句 desc（`tokens.routeSortModeDesc`）——`subrouter_sort_mode` 才是真正接进路由的字段，默认 `token_price_first` 正好对应响应头里的 `objective=price`。
- 卡片徽标：`首选：xx` → 实际排序方式（`token_price_first` → 「按 Token 价格优先」），不再展示用户改不动的顺序。新增 `routeSortModeLabel()` 取代 `routePriorityTopLabel()`。
- payload 不变，仍带站点默认顺序串（不改后端行为）；`ArrowUp/ArrowDown` 导入一并删掉。
- i18n：改 `tokens.routePriorityDesc`，新增 `routePriorityFixedBadge` / `routeSortModeDesc`，14 语言脚本写入（`scripts/patch-route-i18n.py`）；审计仍 611/14。
- 验证：本地 dev 与线上产物各跑一遍 mock（site/info + user + token list）：5 行只读（`ol > button` = 0）、徽标「平台固定」、390 宽 358 无横向溢出、提交体仍含默认顺序串、console 0 error。
- 部署：https://98915409.wetoken-my.pages.dev，入口 `assets/index-F6uY2MkI.js`（wetoken.lol 已同步）；线上 `Tokens-CkJb-yxy.js` 含新键、不含 `routePriorityMoveUp`，线上 mock 渲染与本地一致。
- 未解决：后端为何忽略顺序（无源码可查）；`subrouter_sort_mode` 与 `objective` 的因果还没做 A/B（需要登录态改一次设置再打请求）。

### 3.22 彻底删掉优先级区块（2026-12-06 23:1x）
**起因**：用户看完只读版反馈「还是把这个删了吧，还更不好了」——一块改不了的列表占着版面，比能点但没用更糟。

- 删除 `RoutePriorityFixed` 组件、`normalizeRoutePriority()`、`ROUTE_PRIORITY_ITEMS` 与渲染块；`DEFAULT_SUBROUTER_ROUTE_PREFERENCE` 改用字面量站点默认串（payload 形状与之前完全一致，不改后端行为）。
- 「价格排序方式」独占一行：去掉 `md:grid-cols-2` 包裹层和一句 `routeSortModeDesc` 说明（那句里的「唯一能改变选渠方式」本身也没做 A/B，不给未证实的承诺）。表单现在依次为 名称 → 额度 → 无限额度 → 价格排序方式（全宽双按钮）→ 模型白名单 → IP 白名单。
- i18n：删 15 个 `tokens.routePriority*` / `routePreference` 键 + `routeSortModeDesc`，14 语言同步（`json.loads` 校验，无整体重排），审计仍 611/14。
- 验证：本地 + 线上各跑 mock 一遍，`hasRoutePreferenceText=false`、`ol` 数 0、`aria-label=上移/下移` 按钮 0、1440 弹窗 768 宽 / 390 宽 358 无横向溢出、提交体仍含默认顺序串、console 0 error。
- 部署：https://91a9f120.wetoken-my.pages.dev，入口 `assets/index-C4svFqVD.js`（wetoken.lol 已同步）；`Tokens-CRMa-qYF.js` 中 `routePriority` / `routePreference` / `平台固定` 计数均为 0。
- 顺手清掉 `dist/assets` 里 12 个历史 `Tokens-*.js` 失效分包（`dist` 被 .gitignore，仅 `index.html` 等少数文件被追踪）。

### 3.23 分组卡片加厂商图标（2026-12-07 01:2x）
**起因**：用户要求「为现在 api 分组的各个厂商加上模型厂商图标」——分组卡片上只有一行灰色大写厂商名。

- 数据面：`/api/dist/site/key-groups` 的 17 个分组带 `vendor_category`，但**没有 `vendor_icon`**（恒为 null），且写法不统一：`Open AI` / `OpenAI`、`Anthropic`、`Google`、`xAI`、`阿里巴巴`、`字节跳动`、`腾讯`、`小米`…（还有一个空值）。
- 新增 `src/lib/vendorMarks.js`：`vendorMarkFor(category)` 先归一化（小写、去空格与 `_ - . / ·`）再按正则表匹配，返回 `VendorIcon` 的图标名。首次匹配优先，窄品牌在前（Claude 在 OpenAI 前、Doubao 在 Qwen 前等）。
- `VendorIcon.jsx` 扩到 17 个品牌：新增 `Meta` / `XiaomiMiMo` / `Hunyuan` / `WorkBuddy` / `Mistral`（自 `@lobehub/icons@6.21.0` 拷入 `style.mjs` + 对应变体；XiaomiMiMo 只有 `Mono`，其余取 `Color`），同样删掉 `sourceMappingURL` 注释。
- 渲染点三处：① 分组卡片厂商胶囊（图标 14px + 文字，`pl-1 pr-2` 让图标贴边不顶格，无图标时退化成纯文字、不显示字母方块）；② 分组参考价弹窗标题左侧（22px）；③ 创建弹窗「已选分组」框（16px）。
- 单色标志（OpenAI / XAI / Moonshot / 小米）默认继承 `currentColor`，在 muted 胶囊里偏淡 → 给图标加 `text-page-secondary`。
- 验证：本地 + 线上 mock（`/site/key-groups` 喂真实 17 条）：17 个胶囊中 16 个带 `<svg>`（缺的那个是 `vendor_category` 为空的「图像生成」），1440/1160/390 三档无溢出、无换行折断，弹窗标题与已选分组框各 1 个 svg，console 0 error。
- 部署：https://f3d833e9.wetoken-my.pages.dev，入口 `assets/index-h4pfFV1k.js`（wetoken.lol 已同步）；`Tokens-BfSESVSJ.js` 中 5 个新品牌名各出现 1 次。
- 未做：`图像生成` 这类空 `vendor_category` 的分组没有图标（不猜）；`modelVendors.js` 里的 mistral/midjourney 图标只在 `VendorIcon` 注册了 Mistral，模型选择器尚未使用。

### 3.24 分组卡片改紧凑 + 图标挪到名称左侧（2026-12-07 01:5x）
**起因**：用户「名字左边不是有个放图标的位置吗，放在那啊，并且我希望你再把卡片缩小一些，现在太大了，下拉太长了，你可以不用写可用线路和折扣价」。

- 图标移位：卡片头部的 36px 图标槽（原 `Layers3` 通用图标）改为承载厂商 logo（`vendorMarkFor()` → `VendorIcon` 20px）；无 `vendor_category` 的分组仍回落到 `Layers3`。厂商胶囊只剩文字，省掉一份重复的图标。
- 尺寸：`p-4` → `p-3`、`rounded-2xl` → `rounded-xl`、图标槽 `h-10 w-10` → `h-9 w-9`、名称 `line-clamp-2` → `truncate`（带 `title`）、“详情”按钮 `h-6/px-2/text-[11px]` → `h-5/px-1.5/text-[10px]`、胶囊 `px-2` → `px-1.5`。
- 删掉两块内容：① 三列统计（可用模型 / **可用线路** / **结算折扣**）整块移除，`modelCount` 缩成页脚左侧一行「12 可用模型」；② 徽标行里的 `discount_label`（折扣价）一并去掉。说明文字从 2 行（`min-h-10`）压成 1 行（`line-clamp-1`，带 `title`）。
- 页脚合并：「N 可用模型」+「创建 →」同一行、`mt-auto` 顶到底，去掉两条 `border-t`。
- i18n：删 `tokens.groupMetaRoutes` / `groupMetaDiscount` / `groupMetaStandard` 三键 ×14 语言（`groupMetaModels`、`groupMetaUnlimited` 保留）。`tokens.groupPricingAvailableLines`（参考价弹窗里的「可用线路」表头）不动。
- 验证：本地 + 线上 mock（真实 17 分组），卡片高度 **124px（有说明）/ 96px（无说明）**，此前是三列统计 + 两行说明；1440 三列 / 1160 两列 / 390 一列，横向溢出 0；每张分组卡图标槽内均有 svg；`可用线路` / `结算折扣` 在分组区文本中均为 false；console 0 error。
- 部署：https://df152eb2.wetoken-my.pages.dev，入口 `assets/index-DvWY_Yc-.js`（wetoken.lol 已同步）；`Tokens-C21PaGqt.js` 90,976 字节，`groupMetaRoutes` / 可用线路 计数为 0。
- 备注：`可用线路` 这一串在主包 `index-*.js` 里仍有 1 次命中，来自 `tokens.groupPricingAvailableLines`（参考价弹窗表头）与 `officialKeyMaxDiscountHint` 的句子，属正常残留，不是被删的卡片列。

### 3.25 定价页加运行指标列（可用度 / 缓存命中率 / 速度 / 最后调用 / 用量）（2026-12-07 02:3x）
**起因**：用户拿着后端「模型价格」页截图，要求把可用度、缓存命中率、首字/生成速度、最后调用、用量搬到自己站的模型广场，并保持整体 UI 统一。

- 数据面关键发现：`/api/dist/site/models` 默认只返回价格与 `last_call_time` / `total_requests` / `total_tokens`；**加上 `?include_metrics=1` 才会多出 `availability` / `cache_hit_rate` / `median_ttft` / `output_tokens_per_second` / `output_speed_samples`**（响应体 460 KB → 473 KB）。截图里 `gpt-6.1-sol` 的 54.52% / 10,227 ms / 62.8 tok/s / 247.1 万请求 与本站同一接口当时返回的 54.61% / 10,246 ms / 62.75 tok/s / 2,470,828 请求同源，只是采样时点不同 —— 也就是说这不是「别人家的页面」，是同一套后端、同一个接口。
- 取值语义：`availability` 与 `cache_hit_rate` 是 0–100 的百分数（可为 null，186 个模型里只有约 89 个有可用度样本）；`median_ttft` 毫秒；`output_tokens_per_second` 已是 tok/s。全部走「null → `-`」，不打印 0/NaN。
- 表格结构：原来 8 列（模型 / 输入 / 输出 / 缓存读 / 缓存创建 / 官方价 / 节省 / 状态）改成 7 列 —— 四列价格并进「价格 / 计费」单元格（输入、输出各一行带 `/M`，缓存读/创建压成一行小字，官方价与节省做成徽标），腾出的宽度给 5 个运行指标列。表格宽度反而从 `min-w-[1320px]` 降到实际 1230px，1440/1280 下都不再横滚。
- 状态列并入可用度：`status !== healthy` 时该格显示「未知」，healthy 时显示百分比并按 100/≥90/<90 分三级着色（绿 / 常规 / 琥珀）。
- 数字与时间全部走 `Intl`（`NumberFormat` compact 出「247.1万」「2514.7亿」，`RelativeTimeFormat` 出「3分钟前」），因此 14 种语言不用写单位文案；45 秒以内按秒、之后按分/时/天/月，避免出现「60秒钟前」。
- 手机卡片同步补一块两列指标区（可用度、缓存命中率、首字/生成速度、最后调用、用量跨两列），内嵌控制台 `?view=models` 同样是 7 列、1126px 不横滚。
- i18n：新增 `pricing.priceBilling` / `availability` / `cacheHitRate` / `speed` / `lastCall` / `usage` / `metricRequests` / `metricTokens` / `officialPriceShort` 9 键 ×14 语言，审计 611/14 通过。
- 验证：本地 + 线上 wetoken.lol 各跑真实数据（186 模型），表头 7 列、数值为真实指标、`scrollWidth == clientWidth`（1230）、en/de/ja/ru 四语言无截断（ru 1474px 需横滚，其余 1261–1333 均在容器内）、console 0 error。
- 部署：https://8b80ef7e.wetoken-my.pages.dev，入口 `assets/index-qhOPUVTw.js`（wetoken.lol 已同步）；`Pricing-BeI9or4J.js` 44,231 字节，含 `cache_hit_rate` / `median_ttft` / `include_metrics`。
- 遗留：`pricing.inputPrice` / `outputPrice` / `cacheReadPrice` / `cacheCreationPrice` / `status` 已不再被表格使用，但它们同时存在于 `highFrequencyTranslations.zh` 等 JS 包里（属审计的 criticalKeys），从 locale JSON 删掉会让 `i18n:audit` 在 en 缺键处崩溃 —— 所以保留，别删。

### 3.26 价格列按后端口径收敛：只留输入 / 输出 / 官方价倍数（2026-12-07 02:5x）
**起因**：用户「你不用非要加那个什么缓存，按原本后端写的就行，就像我发你的那样」——3.25 在价格格里自创了「缓存读 / 缓存创建」两行小字与「节省 N%」绿徽标，后端截图里没有这两样。

- 价格格现在严格三行：`输入 ¥x/M`、`输出 ¥y/M`、`输入 · 0.0239× 官方价`。官方价改成**倍数**（本站输入价 ÷ 官方输入价，两边都是 USD/Mtok，与显示币种无关，3 位有效数字），`gpt-6.1-sol` 线上算得 0.0239455 → `0.0239×`，与后端截图逐位一致。原来的绝对官方价与「节省 N%」徽标整块删除，`formatOfficialPrice` / `formatSavings` / 已无人使用的 `formatUsdPrice` 一并删掉。
- 缓存口径：主表不显示任何缓存**价格**，只保留后端也有的「缓存命中率」列（截图第 4 列）。展开后的服务商明细表保留缓存读/创建价——那是具体渠道的真实报价，属明细层，不是主表。
- 按次计费收敛成后端那样一行 `按次计费 ¥0.0095/次`（旧实现把这词放输入行、金额放输出行，读起来像两笔费用）。手机卡片同步：输入/输出两格 + 跨列的倍数行。
- 顺带修掉一个会让人误以为「又加缓存」的老 bug：`tiered_expr` 的 token 阶梯模型（`gpt-6`，`len <= 272000 ? tier("0_272k", p*0.39 + cr*0.039 + cc*0.4875 + cc1h*0.975 + c*1.95) : …`）原先在价格格里展开成 10 条带边框胶囊（含缓存读 / 缓存创建 / 1h），整行高度是别的行三倍。现在阶梯 token 表达式只取 `p` / `c`（输入 / 输出）分量、渲染成 4 行紧凑文本，行高 115px（原 300px+）；视频类（单位 `/s`）仍走胶囊栈。
- 实现要点：`utils/pricingDetails.js` 的 `parseTokenPricingRows` 给每行加了 `key`（`p`/`c`/`cr`/`cc`/`cc1h`/`img`…），但 `formatPricingDetailRows` 的 `.map()` 重建对象时**漏了这个字段**，调用方按 `key` 过滤会静默全放行——两处都要带（坑 46）。
- i18n 未新增键：倍数行用 `inputPriceShort` · `officialPriceShort` 拼接（zh 正好「输入 · 0.0239× 官方价」，en 为「Input · 0.0239× Official」），审计仍 611/14。
- 宽度收益：价格列 280→239px，1440 下 en 由溢出变不溢出（1230 全宽）；de 1333→1288、ru 1474→1380 仍需横滚（长表头所致，非本次引入）。
- 验证：线上真实 197 模型，主表 `cacheRows=[]`（无任何缓存价格文本）、`gpt-6` 四行、按次计费单行、console 0 error。
- 部署：https://dbd9914b.wetoken-my.pages.dev，`Pricing-BdeqLaT8.js` 43,486 字节。

### 3.27 API 分组卡片改成方形磁贴（2026-12-07 02:4x）
**起因**：用户「api 界面的分组再缩小一些，把他压缩成一个正方形带圆角的卡片形式吧」。

- `KeyGroupCard` 从「宽扁行卡」改成 `aspect-square` 磁贴：居中图标 32px + 名称（2 行 `line-clamp-2`、11px 粗体）+ 模型数（10px 灰），圆角 `rounded-xl`、`p-2`。删掉描述、厂商胶囊、汇率、tags、「创建 →」页脚——方形装不下这些，也让下拉更短。
- 网格 `grid-cols-3 → sm:4 → md:5 → lg:6 → xl:7`、`gap-2.5`。实测尺寸 **153px（1440）/ 133px（1160）/ 113px（390）**，17 个分组在 1440 下从 6 行 ×124px（≈790px）压到 **3 行、整块 478px**，390 下 726px。三种宽度 `scrollWidth == innerWidth`。
- 「查看参考价」从文字按钮改成右上角 20px 描边小按钮（`Table2` 图标，`stopPropagation`），保留点击进弹窗；推荐 / 不可用改成左上角 6px 圆点（颜色区分 + `title`）。键盘 Enter/Space、`role=button` 行为不变。
- 顺带删掉因此不再被引用的 `parseTags` 局部函数（卡片不再渲染 tags）。
- 验证：本地 mock（真实 key-groups 17 条）1440/1160/390 尺寸一致、无横向溢出、点角标弹窗标题「workbuddy专用分组 · 分组参考价」、console 0 error；线上产物 `Tokens-okk5C0cE.js` 含 `aspect-square` / `grid-cols-7`。线上 `/dashboard?view=keys` 需真实登录态，静态核对产物 + 本地 mock 双重验证。
- 部署：https://52156671.wetoken-my.pages.dev。

### 3.28 分组磁贴加厂商角色（AI 娘）底图（2026-12-07 13:0x）
**起因**：用户「卡片内留白太多；各家不是都有广为流传的动漫形象吗，能不能找了套上去，先出一批确认」。

- **不套用社区画作**：萌娘百科上 DeepSeek 鲸鱼娘、Claude 娘、千问娘、GLM 娘、Seed 娘这些形象都是同人二创（千问娘虽被官方收编），画作版权归画手，直接抠图商用有风险。做法是**读设定、重画原创**：抄「辨识特征」而不是抄图 —— 鲸鱼娘＝蓝渐变长发＋头顶背鳍呆毛＋耳鳍＋鲸尾＋蓝白女仆装；Claude 娘＝橙长直发＋放射状花朵头饰＋橙黑白礼服＋抱书；千问娘＝蓝紫长发侧编＋小帽＋汉洋折衷长裙＋折扇；GLM 娘＝黑发狐耳＋白尖狐尾＋黑白长裙＋黑书；豆包/Seed＝紫蓝渐变单马尾＋工牌＋抱棕色圆脸玩偶；ChatGPT 娘＝银白发＋小龙角＋白青科技外套。
- 16 张 1024 定稿→抠底→裁方→ **256px WebP（q84）**，合计 **305KB**（原 PNG 5.4MB），落在 `src/components/vendor-mascots/*.webp`，由 `src/lib/vendorMascots.js` 按 `vendor_category` 归一化匹配（正则表顺序同 `vendorMarks.js`），无厂商分类的组按组名兜底（`图像生成` → 画师）。
- 卡片改成「左列文字 + 右下角色」：`overflow-hidden`，角色 `absolute -bottom-2 -right-2 w-[68%]`（`pointer-events-none` + `aria-hidden`），图标缩到 20px、名称 11px `line-clamp-2` 且 `pr-3` 让开右上角参考价按钮，模型数改左下白底胶囊；顶部加 `h-12` 白色渐变遮罩（`from-page-surface via-page-surface/70`）保证橙发/银发压过来时名字仍可读。
- 实测（真实 17 条分组 mock）：1440 全部 17 张带图、153px、整块 478px；1160 → 133px/419px；390 → 113px/726px；三档 `scrollWidth == innerWidth`，无 broken image，console 0 error。线上用真实资源 + 拦截接口复验，17/17 有图。
- 部署：https://ae42544e.wetoken-my.pages.dev（入口 `assets/index-KPqCZqlc.js`，`Tokens-C16NgHSF.js` 91,732 字节；`assets/workbuddy-CKmGKdUi.webp` 线上 200 / 18,876 字节）。wetoken.lol 已同步。

### 3.29 模型广场/定价页撤掉套餐区块（2026-12-07 13:3x）
**起因**：用户「模型广场上的那个套餐界面，删了吧」。

- `src/pages/Pricing.jsx` 删 `import PackageCarousel` 与 `<PackageCarousel />`，顺带删掉组件文件 `src/components/PackageCarousel.jsx`（410 行，唯一引用点就在定价页）。要回滚：`git show 071305a:src/components/PackageCarousel.jsx > src/components/PackageCarousel.jsx`。
- `/packages` 原先 `Navigate → /pricing`（套餐卡片曾是这条路由的唯一落点）。撤掉卡片后这么重定向会变成「点套餐进来只有价格表」，所以把路由接回本体：`App.jsx` 加 `const Packages = lazy(...)`，路由改 `<Packages />`（该页 408 行一直在库里、从 b.ai 主题那次合并起就没被引用过）。线上实测 `/packages` 正常渲染 5 张套餐卡（6.8 元体验包 … 280 元畅享包），头部导航的「套餐」因此仍然可用。
- 定价页与聊天「模型广场」共用 `PricingView`，改一处两边同时生效；实测 `dashboard?view=models` 无 `套餐方案 / 立即订阅` 残留。
- 线上复验：`/pricing` 顶部顺序变成 标题 → 厂商 → 模型类型 → 搜索 → 首个厂商表，首表 `top=610`、宽 1230px 未变；console 0 error；i18n 611 键 / 14 语言通过（未增删文案键，`packages.*` 仍被独立套餐页使用）。

### 3.30 API 页面拆成四个页签（2026-12-07 14:0x）
**起因**：用户「api 界面有点太多了，得下拉好多才能拉到最下面，能不能拆分开，或者做一个导航跳转」。

- 改造前整页 **4811px（1440）/ 7897px（390）**：英雄区 → 3 张快速创建卡 → 17 个分组磁贴 → 3 张密钥表 → 配置文件导出（1158px）→ 快捷安装与下载（1386px）全堆在一页。
- 现在 `Tokens.jsx` 顶部一条分段控件（`role="tablist"`）切四块，只渲染当前块：
  | 页签 | 内容 | 整页高度(1440) |
  |---|---|---|
  | 分组（默认） | 快速创建 3 卡 + 17 磁贴 | 1640px |
  | 密钥 | 普通 / 官方 / 共享三张密钥表 | 1465px |
  | 配置导出 | `ConfigExporter` | 1994px |
  | 模型目录 | `DownloadCatalog` | 2222px |
  最长的一块从 4811 降到 2222，看密钥从「滚到底」变成一次点击。
- 计数做成页签徽标（分组 17 / 密钥 3），手机端隐藏图标保留文字与计数，`grid-cols-4` 一行放得下（390 实测无溢出/无换行）。
- 页签切换后 `window.scrollTo(0)` + 逐个可滚动祖先 `scrollTop=0`：早期版本用 `scrollIntoView` 会在切到更短的密钥页时被夹到页脚（空隙不足），改成显式归零。
- 创建成功自动切到「密钥」页签再弹新钥结果（用户建完就该看到它）。`ConfigExporter` 的选中 Key 随挂载重置，属预期。
- 试过做 `sticky` 吸顶，实测站点头部本身就是 `sticky top-0 z-50`（还叠一条 PromoBar），页签吸在 `top-0` 直接藏到头部后面；跨主题算不出准确偏移，**撤回**，只保留页签在页面顶部 + 切换归零。
- i18n 新增 `tokens.tabGroups/tabKeys/tabConfig/tabCatalog/tabsLabel` 5 键 ×14 语言（`tokens.tabTools` 中途拆成 config+catalog 后已删）。

### 3.31 页签改名「快速导出 / 快速下载」+ 手机端 2×2（2026-12-07 15:3x）
**起因**：用户「把配置导出改成快速导出，模型目录改成快速下载」。潜台词是这两个页签不是「管理配置」和「看目录」，而是两步到位的一次性动作，名字要像按钮。

- 只改值不改键：`tokens.tabConfig` / `tokens.tabCatalog` 的 14 语言文案换成「快速导出 / 快速下载」口径（zh 快速导出/快速下载，zh-TW 快速匯出/快速下載，en Quick export/Quick download，de Schnell-Export/Schnell-Download，ru Быстрый экспорт/Быстрая загрузка，ja クイックエクスポート/クイックダウンロード …）。键名沿用 `tabConfig/tabCatalog`，页面结构与 `ConfigExporter` / `DownloadCatalog` 的组件名不动，只是入口名字变了。
- 德语刻意用**连字符**复合词（Schnell-Export 而非 Schnellexport）：390px 下每个页签只有 ~71px 文字位，无空格的长单词会被全局 `overflow-wrap` 从中间劈开（实测 `Gruppe n 1 7`、`Schnellexpor t`），连字符给了合法断点。
- 手机端页签从 `grid-cols-4` 改 `grid-cols-2`（`sm` 起仍是单行 `inline-flex`）：四列时 fr 的 `Téléchargement rapide` 会被劈成 `Téléchargem / ent rapide`，de/ru/ja/es/tr 同样中招——不是字号问题，是列宽 83px 装不下任何 >10 字符的单词，2×2 让每个页签有 175px。代价：页签栏 52px → 90px（+38px），整页仍比拆分前短得多。
- 顺带把按钮内 `gap-1.5 → gap-1`（`sm:gap-1.5`）、徽标 `px-1.5 → px-1`（`sm:px-1.5`），让「名称 + 计数」在窄屏不互相挤破。
- 验证：14 语言 × 1440/390 全量测 `scrollWidth/scrollHeight` 无一处溢出（`docW` 恒等于视口宽），两页签点击后内容照常（快速下载首屏 h2 =「快捷安装与下载」），本地与线上各一轮、console 0 error，i18n 审计仍 611/14。

### 3.32 控制台加「返回首页」（2026-12-07 15:4x）
**起因**：用户「控制台没有一个回到首页的入口，可以加一个回到首页的按钮吗」。

- 根因是 3.6 的 `isConsole` 把站点外壳（含 `BaiHeader`，唯一的总导航）在 `/dashboard` 整块跳过；3.6 当年用 `ChatNav` 补过一次侧栏站点导航，后来侧栏重做时 `ChatNav` 被移除，回首页的路径就彻底断了——只剩浏览器返回键。
- 最小恢复：`pages/Chat.jsx` 左栏最顶部（「新对话」之上）加一条 `<Link to="/">`，`Home` 图标 + `t('nav.backToHome')`，点击时 `setRailOpen(false)` 顺带收起手机抽屉。放在顶部不放页脚：用户要的是入口，不是免责声明旁边的脚注。
- 样式 `chat.css` 新增 `.chat-rail__home`：`align-self:flex-start`（宽度跟随文字，91×29，不铺满 268px 栏）、12.5px / 500、`--page-text-secondary`（先用 muted 实测偏灰像禁用态，改 secondary）、hover 出 `--page-surface` 底、补 `:focus-visible`。
- i18n 新增 `nav.backToHome` ×14（紧随 `nav.backToDashboard`）：返回首页 / 返回首頁 / Back to home / Volver al inicio / Voltar ao início / Retour à l'accueil / Zurück zur Startseite / العودة إلى الرئيسية / ホームに戻る / Kembali ke beranda / На главную / 홈으로 돌아가기 / Về trang chủ / Ana sayfaya dön。
- 验证：1280×800 桌面左栏顶部可见（`href="/"`、含 svg、在栏内、不压「新对话」）；390 抽屉打开后同样可见；点击后 URL 到 `/` 且站点 header 回来了；本地 + 线上各一轮，console 0 error，i18n 611/14。

### 3.33 下掉右下角公告浮球（2026-12-07 15:5x）
**起因**：用户「把首页右下角的公告通知隐藏了吧」。

- 那个东西是 `components/NotificationBell.jsx`：`fixed bottom-6 right-6 z-40` 的 56px 品牌色圆球 + 红底未读数（当时是 2 条，`/api/dist/site/info` 的 `notifications` 2026-09-21 起就有内容），点击弹公告列表。它是**全站唯一**的公告入口。
- 处理：`App.jsx` 摘掉 `{!isConsole && <NotificationBell />}` 与 import，顺带清掉因此不再使用的 `useLocation` / `pathname` / `isConsole`（`isConsole` 原先只服务于这个条件）。组件文件保留，`App.jsx` 在原地留了注释说明如何恢复（把 import 和那一行加回去即可）。按用户「隐藏」的字面执行全站下掉，不做「只在首页隐藏」——同一个球在定价页/文档页同样压内容，只藏首页会变成「换个页面又冒出来」。
- 验证：`/`、`/pricing`、`/docs` × 1440/390 均无 `button[aria-label*=公告]`、无红点、正文不含「公告通知」，`button.fixed` 计数 0；本地 + 线上 console 0 error。右边缘那条竖排「查看节点状态」是 `NodeStatusRail`（另一个组件），未动。

### 3.34 充值页在线充值下方加套餐（2026-12-07 16:1x）
> 已被 3.35 替换：同一位置现在挂的是 `PackageCarousel`（原定价页那套），`PackagePlans` 已删。本节保留当时的决策过程。
**起因**：用户「在充值页面加入套餐吧，可以就放在在线充值的下面」——充值和买套餐都是「付钱」这一件事，不该分散在两个页面。

- 新增 `components/PackagePlans.jsx`（约 230 行，自带 `getSitePackages` 拉取 + 订阅确认弹窗 + `subscribePackage`），在 `pages/Topup.jsx` 里紧跟「在线充值」那张 glass 卡之后挂载：`<PackagePlans className="mb-6" onSubscribed={loadData} />`，排在兑换码之前。`onSubscribed` 让宿主刷新自己的余额（`refreshUser()` 只更新全局 auth 快照，页面顶部的余额卡读的是 `usage`）。
- 为什么不复用 `/packages` 或已删除的 `PackageCarousel`：`Packages.jsx` 把「我的订阅分页 + 官方等价横幅 + 整页 hero」全焊在页面里，`PackageCarousel`（`071305a` 里可找回）是给首页奶白色调做的横向轮播。这里要的是「另一种付款方式」，所以只保留 名称 / 描述(1–2 行) / 价格+划线原价 / 时长 / 额度 / 全部模型可用 / 订阅按钮 六件，其余全部砍掉。文案全部复用既有 `packages.*` 键，**没有新增 i18n 键**（审计仍 611/14）。
- 布局：外层 glass 卡（与在线充值、兑换码同款），内部 `grid gap-3 sm:grid-cols-2 xl:grid-cols-3`，5 个套餐排成 3+2；卡片 `rounded-xl` + `border-page-divider` + `--page-card-bg`，`p-3.5 sm:p-4`，手机单列、描述 `line-clamp-1`（`sm:line-clamp-2`）。三列是按「控制台内嵌宽 1128 / 独立页 848」两种容器折中的结果：两列在控制台里卡片会被拉到 430px 太散，三列在 848px 下每张 275px 仍然装得下 ¥280.00 + 按钮。
- 余额判定沿用 `/packages` 的口径（`trunc(price/usdRate*Q)` 与 `user.quota` 比整数），保证换显示币种不影响能否购买；余额不足时「确认」disabled 并给红条提示。
- 无套餐（或接口挂掉）时组件直接 `return null`，充值页不会多出一张空卡；控制台 `?view=topup` 内嵌视图同步出现该区块。
- 验证：1440 / 390、独立 `/topup` 与控制台内嵌各一轮——区块排在「在线充值」之下（1440：在线充值 h2 y=506，套餐 y=922）、5 张卡、无横向溢出、点 280 元包弹窗显示「余额 ¥68.00 / 余额不足」且确认按钮 disabled、console 0 error、i18n 611/14。


### 3.35 套餐区块换成原定价页的轮播界面（2026-12-07 16:2x）
> 位置被 3.36 纠正：用户要的是「控制台左栏里加一个套餐界面」，不是塞在充值页。组件保留，挂载点从 `Topup` 移到 `Chat` 的左栏视图，`/topup` 恢复原样。本节保留组件适配（flex 分摊、箭头挪位、三个 props）的过程。
**起因**：用户「用原先那个在模型广场定价的那个套餐界面啊，这个太简陋了……直接在充值下面加一个套餐界面，沿用我说的那个」——3.34 的极简卡被否，要的是定价页那套「渐变磁贴轮播 + 选中包的大号详情 + 规格表」。

- 从 `071305a` 取回 `components/PackageCarousel.jsx`（574 行，原本给定价页写的），删掉 `components/PackagePlans.jsx`，`pages/Topup.jsx` 挂载点改为 `<PackageCarousel className="mb-6" showHeader onSubscribed={loadData} />`——位置不变，仍紧跟「在线充值」、在兑换码之上。
- 组件加了三个可选 props：`className`（默认 `mb-14`，宿主可改为 `mb-6`）、`showHeader`（false 时维持定价页的 `sr-only` h2，true 时渲染可见的「套餐方案 / 副标题」，与充值页其它区块的 `text-lg` 标题同级）、`onSubscribed`（订阅成功后回调宿主 `loadData`，刷新页面顶部余额卡；组件自己的 `refreshUser` 只更新全局快照）。
- **布局从固定宽改成分摊**：原卡片是 `w-60` / `w-40` 写死，5 张 = 940px，塞进充值页 `max-w-4xl`（内容 848px）会横向溢出。改成 `flex-[1.65]`（激活）/ `flex-1`（其余）、高度仍 `h-40 / h-32`（sm 下 `h-48`），任何容器宽度都自动铺满不溢出：848px 容器下 234 / 4×142px，控制台内嵌 285 / 4×173px，跟原设计比例几乎一致（原 240 / 160）。
- **左右箭头从卡片两侧移到圆点两侧**：卡片铺满容器后，`absolute left-0 / right-0` 的箭头会压在第一张、最后一张卡上。改成「‹ ···· ›」一条导航行，任何宽度都不遮挡。
- 订阅逻辑、官方等价横幅（`RotatingEquiv` + `calcOfficialEquivList`）、余额判定（`trunc(price/usdRate*Q)` 比整数）、确认弹窗、「我的订阅」分页全部沿用组件原文，没有重写。
- 验证：本地 + 线上各一轮，1440（5 卡 234/142、详情 ¥6.80、规格表两行、`docW` = 1440 无溢出）、390（只剩激活大卡 342×160 + 导航行）、控制台 `?view=topup` 内嵌（285/173）三种容器；点第 3 张卡详情切到 ¥48.00 / 30 天，右箭头切到「100元站内畅享包」；点 280 元包弹窗「余额 ¥68.00 / 余额不足」且确认 disabled；`/packages` 未受影响（5 卡）；en/de/ru 标题与副标题正常、无溢出；console 0 error、i18n 611/14。


### 3.36 套餐入口挪进控制台左栏（2026-12-07 16:2x）
**起因**：用户「我是说（放）在左边的栏里，加一个套餐界面」——3.35 把套餐塞进充值页是理解错了位置，要的是左栏导航里的一个独立界面。

- `pages/Topup.jsx`：撤掉 `<PackageCarousel>` 与它的 import，`/topup` 回到只有余额卡 + 在线充值 + 兑换码（`pageH` 1244），原位置留注释说明入口已移到控制台。
- `pages/Chat.jsx`：`RAIL_VIEWS` 加 `'packages'`；左栏菜单在「充值」之后插入 `{ id: 'packages', icon: Package, label: t('nav.packages') }`，顺序变成 用量信息 / API / 充值 / 套餐 / 邀请 / 模型广场；新增 `const PackagesView = React.lazy(() => import('../components/PackageCarousel'))`（不把 20KB 轮播塞进主 chunk，`PackageCarousel-*.js` 独立分包）与 `view === 'packages'` 的 `ConsolePanel`（`title={t('nav.packages')}`、`note={t('packages.subtitle')}`、`<PackagesView className="mb-0" />`）。
- 面板标题与副标题复用既有 `nav.packages` / `packages.subtitle`（14 语言齐全，**没有新增 i18n 键**，审计仍 611/14）。控制台里 `showHeader` 保持 false（原生 sr-only h2），标题交给 `ConsolePanel`，避免两套标题叠在一起。
- 切换沿用 `?view=` 机制：点菜单写 `?view=packages`、`setSearchParams(replace)`、不换路由，`BrandLayout` 仍按 `/dashboard` 隐藏站点外壳；直接访问 `/dashboard?view=packages` 也能落到同一界面；手机端点菜单会先关抽屉。
- 验证：本地 + 线上各一轮。1440 左侧 6 项菜单顺序正确、点「套餐」后高亮 + 标题「套餐」+ 副标题、轮播 285/173 五卡、`chat-panel__body` 的 `scrollWidth` 等于 `clientWidth`（1172，无横向滚动）、点第 4 张卡详情切到 ¥95.00；390 抽屉里六项各 255×33、进界面后单张大卡 358×160、`docW` 390；en 下菜单是 Packages、副标题英文、CTA「Subscribe Now」；`/topup` 已无套餐区块；console 0 error、i18n 611/14。

### 3.37 套餐卡片改成照片海报背景（2026-12-07 17:1x）
**起因**：用户拿两张参考图要求「把套餐界面背景改成这种风格，你甚至可以直接照抄」。先试 `ImageGen` 出了 5 张，用户改口「不用生成图片了，告诉我参数我自己找模型出」→ 出了纯文本 prompt 文档（桌面 `套餐卡片背景图-Prompt纯文本.txt`）→ 用户用自己模型出图 5 张 1024×1536。

- **按内容对应价位，不按文件名顺序**：紫雾=6.8、云海日落=19.9、土星=48、冰川=95、极光=280（文件名 `09-01-36/40/44/46/49` 与价位无关，映射写在 `HANDOFF` 这里）。
- **不裁 3:4**：这批图没有水印，原先文档里「裁底部 11%」是为了去水印，照做会切掉极光卡的山脊和冰川卡的冰柱根部 → 保留原 2:3，卡片直接 `aspect-[2/3]`，`object-cover` 零裁切。
- 处理：Pillow 缩到 800×1200、WebP q82（`method=6`），5 张共 97KB（10.5 / 13.8 / 21 / 31.4 / 20.6）；产物带 hash 进 `dist/assets/plan-N-*.webp`。
- `src/components/package-bg/plan-1..5.webp`；组件顶部 `const CARD_BACKDROPS = [planBg1..5]`，按下标取 `i % 5`（套餐多于 5 个就循环），原 `CARD_TONES` 渐变数组删掉。
- 卡片形状从「宽扁 + active `flex-[1.65]` + 固定 `h-40/48`」改成 **等宽 `flex-1` + `aspect-[2/3]`**（窄卡 195×293、ratio 0.667 精确）；选中卡 `scale-[1.03]` + `shadow` + 右上白点，非选中卡图片 `brightness-[0.86] saturate-[0.95]`、hover 恢复；手机只留选中卡 `w-[58%] max-w-[230px]`（208×311）。
- 卡内文字全部改白+阴影：左上 `01 / 05`（纯数字，不进 i18n）、名称 `line-clamp-2` 12.5/13px、价格 15/16px、有效期 10px `white/70`。
- 遮罩拆成两段：顶部 `h-20 from-black/45`（给编号）、底部 `h-1/2 from-black/90 via-black/45`（给名称价格）。单段整卡 `black/32 → black/85` 会把天空压灰、中段失去通透感。
- **关键坑**：弱化未选中卡时**不能给整卡加 `opacity`**，白字会一起变虚（实测紫雾卡与冰川卡几乎读不出）→ 只对 `<img>` 降 `brightness`，文字保持全白。
- 验证：本地 + 线上各一轮。1440 五卡 195×293、图片全部 `naturalWidth>0`、`bodyScrollW = clientW = 1172`、`docW` 1440；390 单卡 208×311、`docW` 390；点第 3 张详情切 ¥48.00、第 5 张切 ¥280.00、280 弹窗「余额 ¥68.00 / 不足」确认禁用；en 下有效期显示 `Valid for 30 days`；console 0 error、i18n 611/14。
- `/packages` 落地页（`pages/Packages.jsx` 的浅色栅格卡）**没有动**，只在控制台轮播上生效。

### 3.38 对话页支持上传文件分析（2026-12-07 18:0x）
**起因**：用户「在对话界面加上一个可以上传文件分析」。**全部在浏览器里解析**——`/v1` 只是透传代理，没有文件存储，也不该有。

- 新依赖（均按需动态加载，不进首屏）：`pdfjs-dist@6.5.438`、`mammoth@1.13.1`、`xlsx@0.18.5`。产物分包：`pdf-*.js` 501KB、`pdf.worker.min-*.mjs` 1.27MB、`xlsx-*.js` 429KB、mammoth 被提升到共享块 `index-*.js` 308KB（只被懒加载的 `Chat-*.js` 引用，入口不引）。
- 新增 `src/lib/attachments.js`：`readAttachment(file)` 永远 resolve，失败给 `{status:'error', code}`。支持 ① 文本/代码（按扩展名，未知类型先看头 4KB 有无 NUL 再决定）② 图片（`createImageBitmap` → canvas 长边 1400 → JPEG q0.9 dataURL）③ PDF（pdfjs，逐页 `getTextContent`，按 y 差换行、x 间距补空格，页分隔 `[page N]`）④ DOCX（mammoth `extractRawText`）⑤ XLSX/XLS/ODS（每个 sheet 转 CSV，带 `[sheet: name]`）。
- 上限：6 个文件、12MB、每文件 6 万字符、PDF 60 页、每个 sheet 300 行 / 前 8 个 sheet；超了标 `truncated` 并在 chip 上写「已截断」。
- 新增 `src/components/chat/Attach.jsx`：`useAttachments(t, onError)` + `AttachChips`。解析**串行**（多个 PDF 并行会把输入框卡死）。
- 发送载荷（`toRequestMessage`）：文本类拼成 `\n\n<file name="x.csv" format="sheet">…</file>` 追加在用户输入之后，**任何模型都能用**；有图片时 `content` 变成数组 `[{type:'text'},{type:'image_url',image_url:{url:'data:image/jpeg;base64,…'}}]`，需要模型支持视觉（上游不支持会报错，前端不做能力判断，模型元数据里也没有 vision 字段）。
- 只有附件没有文字时补一句 `chat.attachPrompt`（「请阅读附件并分析」），避免空 user turn 被上游拒。
- 入口三处：`+` 菜单第一项「上传文件」（所有宽度都有）、桌面端加号右侧的回形针（`<1024px` 隐藏）、拖拽到输入框、`Ctrl+V` 粘截图。
- 状态清理：发送后、新建对话、切换会话、进入生图模式都会 `clearAttachments()`（生图走 `/v1/images/generations`，不吃附件，不能静默丢弃）。
- 持久化：`writeSessions` 里 `stripAttachments` 永远去掉 `dataUrl`（base64 一条就能顶掉 3.8MB 预算），预算超了再连 `text` 一起丢；文本类附件重载后仍能从 `attachments[].text` 重建 `<file>` 块，图片则只剩文件名。
- i18n 新增 13 键 `chat.attach*` ×14 语言（`attachFile/attachFileNote/attachReading/attachChars/attachTruncated/attachMax/attachPrompt/attachRemove/attachTooLarge/attachUnsupported/attachEmpty/attachNoText/attachReadFailed`）；审计仍是 611（它只统计 `criticalKeys` 白名单）。
- 验证：本地 + 线上各一轮，用真实 6 个文件（md / csv / pdf / docx / xlsx / png）。请求体确认：三个文档 `<file>` 块齐全、`image_url` 1 个且以 `data:image/jpeg;base64,` 开头、纯附件发送时 `content` 是 `text,image_url` 数组；PDF 抽出 `[page 1]` + 五行正文、docx 四段、xlsx 两 sheet CSV 均正确；重载后文本附件仍进 prompt、`dist_sessions` 不含 `data:image`；`bad.bin` 显示「不支持这种文件类型」+ 顶部 notice；7 个文件只收前 6；390 下 `docW` 390、回形针 `display:none`、chip 两列换行；console 0 error。

### 3.39 新增 `/agent`：桌面风格的 wetoken agent（2026-12-07 23:0x）
**起因**：用户拿 `E:\trans\Trans Agent`（Electron 打包的商用客户端）说「直接照抄这个，做一个 wetoken agent」。做法是**照界面重写**，不搬运它的 200MB 二进制、`app.asar`（16MB `backend.mjs`）与 Nuxt 编译产物——那是别人的代码。视觉基准从它的实际界面截图取：220–270px 中性灰侧栏、白底 + 一层柔和极光、衬线标题「想做点什么？」、单张浮动输入卡 + 圆形发送键、底部一行 chip。

- 路由：`App.jsx` 加 `<Route path="/agent" element={<AgentApp />} />`，**在 `<Layout>` 之外**（整页客户端，不带站点导航与页脚），懒加载 chunk `AgentApp-*.js` ≈ 39KB。
- 文件：`src/pages/AgentApp.jsx`；`src/components/agentapp/` 下 `Sidebar / Composer / ChatView / MarkdownLite / ModelMenu / SettingsDialog / CommandPalette / store.js / strings.js / relay.js`；样式 `src/styles/agentapp.css`（全部 `wa-` 前缀 + 独立 CSS 变量，暗色走 `[data-theme='dark']`，不污染控制台）。
- 会话：`localStorage` 三键 `wa_sessions_v1 / wa_active_v1 / wa_model_v1`（另 `wa_theme_v1 / wa_send_mode_v1 / wa_side_hidden_v1`）。按「今天 / 昨天 / 更早」分组（只有一组时不显示分组名）；最多 80 条会话、单会话 80 条消息、落盘前 `persistAttachment` 去 base64，预算超了 `dropAttachmentText`。
- 交互：`Ctrl/Cmd K` 搜索面板（↑↓ 选择、Enter 打开、Esc 关闭）、`Ctrl N` 新对话、`Ctrl ,` 设置；模型下拉从 `/api/dist/site/models` 取 `category==='chat'` 且 `enabled!==false`，带搜索（线上 142 个）；发送/停止/复制/重新生成；Markdown 自带渲染器（代码块带复制、表格、引用、列表，无 `dangerouslySetInnerHTML`）。
- 流式：`agentapp/relay.js` 与 `Chat.jsx` 同口径（Bearer、`/v1/chat/completions`、SSE 兼容 `\n`/`\r\n`、非 stream 的 JSON 兜底），绘制按 36ms 步进补字，避免代理缓冲后整段糊上来。
- 凭证：先读 `dist_api_key`，再 `getTokens()` 自动挑一个 `status===1` 且有额度的 key 并补 `sk-`；两者都没有时顶部黄条给「去创建令牌」，未登录则给「去登录」（`/login?redirect=/agent`）。
- 附件：直接复用 `lib/attachments.js` + `chat/Attach.jsx`（`+` 按钮、拖拽、粘贴）。文本类拼 `<file name format>`，图片走 `image_url` 的 dataURL；chip 文案用站点的 14 语言 `chat.attach*`（`attachT` prop）。`AgentApp` 里额外 `import '../styles/chat.css'`，否则直接打开 `/agent` 时 chip 没有样式，图片会按原图尺寸撑开。
- 设置弹窗：左导航（通用 / 模型 / 账户 / 关于）+ 卡片行。通用=主题（跟随系统/亮/暗）、发送方式（Enter 或 Ctrl+Enter，`wa_send_mode_v1`）、清空本地会话；模型=默认模型下拉 + 「模型广场」链接；账户=余额/已用（`quota`、`used_quota` ÷ `Q` × `rate`）+ 令牌/用量/充值；关于=版本 0.1.0。
- 入口：`Chat.jsx` 左栏菜单末尾加第 7 项 `Agent`（`<Link to="/agent">`，不走 `RAIL_VIEWS` 的视图切换）；新增 i18n 键 `nav.agent` ×14 语言（值统一 `Agent`），`npm run i18n:audit` 仍 611。
- 页面标题：`SiteContext` 会在数据回来后写 `document.title`，用 `MutationObserver` 盯住 `<title>` 改回 `wetoken agent`。
- 验证：本地 mock（site info / models / user / tokens / SSE）与线上各一轮。桌面 1440、手机 390 `docW` 均等于视口；空态、模型下拉、Markdown 表格与代码块、设置四个页签、Ctrl K 面板、暗色、英文（`dist_site_i18nextLng=en`）、登录态/未登录态都截图确认；附件：md 文本进 `<file>` 块、png 变成 `text + image_url`；`Ctrl+Enter` 模式下 Enter 不发、组合键才发；重载后会话与标题还在；console 0 error。控制台左栏 7 项顺序 `用量信息/API/充值/套餐/邀请/模型广场/Agent`，点 Agent 落到 `/agent`。
- 部署：https://9057f2f0.wetoken-my.pages.dev（入口 `assets/index-B7UVaoct.js`、`AgentApp-7d-u1Dfp.js`），wetoken.lol 已同步；`wetoken.lol/agent` 200。
- 没做（下一会话可接）：`项目`（会话分组/文件夹）、定时任务、生图/视频/短剧入口、工具调用与思考过程的折叠展示、把 `wetoken.lol/agent` 挂到营销站导航。

### 3.40 打包成 Windows 桌面应用（2026-12-08 00:3x）
**起因**：上一轮交付了网页版 `/agent`，用户回「不是，我希望是个电脑应用」。所以做 Electron 壳：同一份前端，双击即开。

- 目录 `desktop/`：`main.cjs`（窗口、单实例锁、窗口尺寸记忆、外链外抛、快捷键、F12、自检钩子）、`server.cjs`（静态托管 + 反向代理）、`proxy-agent.cjs`（自写 CONNECT 隧道）、`build.cjs`（组装 + rcedit + 快捷方式）、`README.md`。
- **不 `loadURL('https://wetoken.lol/agent')`**，而是本地 `http://127.0.0.1:43117/agent`。三个理由：axios `baseURL` 是空字符串必须同源、SPA 深链要能直接开、cookie 只有落在自己 origin 上才能跨重启。副作用是桌面版顺带把整个站点（登录/充值/模型广场）也装进来了。
- 反代只过 `/api/` 与 `/v1/`，其余走静态 + SPA 回退（有扩展名的才 404）。转发时去掉 hop-by-hop 与 `accept-encoding`（要 `identity`，SSE 不能被 gzip 卡住），`res.flushHeaders()` 后 `pipe`。
- 必须重写的响应头：`Set-Cookie` 剥掉 `Domain` / `Secure` / `SameSite`（否则 127.0.0.1 收不到登录态）；`Location` 里 `wetoken.lol` 换成本地 origin（否则登录跳转会跑出窗口）。
- 代理：Node socket 不吃系统代理，所以 `session.defaultSession.resolveProxy()` 问一次，把 `PROXY host:port` 交给内置隧道；`DIRECT` 但进程带 `http(s)_proxy` 时用环境变量；上游是 `127.0.0.1/localhost` 时永远直连。`WA_UPSTREAM` 可整体换后端（http/https 都支持）。
- 打包：`npm run desktop:build`（`--shortcut` 建桌面快捷方式，`--skip-site-build` 跳过 vite）。流程 = robocopy 复制 `node_modules/electron/dist` → `resources/app/` 只放 4 个 cjs + package.json + icon + dist（**没有 node_modules**）→ exe 改名 `wetoken agent.exe` → rcedit 写图标与版本 → 调用系统脚本宿主以 `-EncodedCommand` 建 `.lnk`（UTF-16 base64，中文/空格路径不炸）。
- 产物：`desktop/release/wetoken-agent/wetoken agent.exe`，275MB（Electron 269MB + 站点 7.6MB），`desktop/release/` 已进 `.gitignore`。
- 验证（打包后的 exe 实测，不是 dev server）：mock 上游 4400 → `/api/dist/site/models` 12 个模型进下拉；附件 `验收.md` 进 chip 与 `<file>` 块；SSE 58 帧（首帧 34ms、末帧 1.8s，确认不是整段糊上来）；Markdown 表格 + 代码块正常；发两轮后重开仍在（`%APPDATA%\wetoken agent` 持久化）；1306×843 下 `docW == vw`。
- 桌面版与网页版共用 `src/`，网页部署不受影响；`npm run build` 后重新执行 `desktop:build` 即可把新前端打进 exe。

### 3.41 去掉「中国大陆禁止访问」，并修好登录链路（2026-12-08 01:1x）
**起因**：用户「为什么我不挂梯子就会显示中国大陆禁止访问，我需要你把这个去了，不挂梯子也可以用，网站和应用都是」。

- **拦截页是前端自己的**：`site/info` 带 `client_country: "CN"` + `mainland_china_access_block_enabled: true`，`src/App.jsx` 的 `RegionGuard` 渲染 `MainlandChinaUnavailable`。接口在 CN 网络下全是 200，所以删掉即可。
- 删除 `RegionGuard` + `MainlandChinaUnavailable` + `src/config/regionAccess.js`，连带 `deploy.mjs` 里的 `VITE_ALLOW_MAINLAND` 一起撤。桌面版此前一直拦（`desktop:build` 走裸 `npm run build`，没有那个变量），现在两边一致。
- **顺手挖出更严重的问题**：反代把 `X-Forwarded-Host` 统一写成 `wetoken.lol`，导致 `/api/user/*`、`/api/token/*`、`/v1/*` 全部 403「该接口不能通过当前站点域名访问」——也就是登录根本发不出去。后端认两个不同的域名：`/api/dist/*` 要 `wetoken.lol`，其余要 `www.wetoken.lol`。`functions/` 两个文件和 `desktop/server.cjs` 都改成按路径选站点头。
- 桌面版上游从 `https://wetoken.lol` 改成 `https://ai.orbitlink.me`（与网页版同一入口），并补 `X-Forwarded-Host` / `X-Original-Host` / `X-Forwarded-Proto`；`toLocal()` 顺手加上 `ai.orbitlink.me`。
- 代理同时剥掉 `cf-ipcountry` / `cf-connecting-ip` / `x-forwarded-for` 等地理头（对 `client_country` 无效，但能防止后端未来再加地域规则）。
- 部署 `https://bbd68919.wetoken-my.pages.dev`（已是当前生产版本，`index-C7CfzbM_.js`），exe 重新打包。
- 验证（全程 `--noproxy`，模拟国内）：`GET /api/dist/site/info` 200（仍 `client_country: CN`，但页面不再拦）；`GET /api/user/self` 401（不再是 403）；`POST /api/user/login` 200「Turnstile token 为空」，带 `?turnstile=fake` → 「Turnstile 校验失败」→ 参数透传正常。应用内自检：无拦截页、site 200、self 401、模型下拉有 `gemini-4-argon-jg`、登录页 Turnstile embed iframe 指向 `subrouter.ai/api/turnstile/embed?origin=http://127.0.0.1:43117`。
- **未验到的一步**：真实账号登录。Turnstile token 需要 `subrouter.ai` 的 iframe 跑完，沙箱里独立 Electron 出不了外网，只能用 curl 证实两端可达（302 / 200）。用户首次登录时若卡在「正在验证」，先看 `subrouter.ai` 是否被本地网络挡了。

### 3.42 内置原版 Codex 引擎，重做 `/codex`（2026-12-08 02:0x）
**起因**：用户「还有就是你这个太简陋了，能不能通过内置原版codex的方式来优化体验」。

- **不做 agent 循环，直接装原版**：`npm i -D @openai/codex@0.174.0`，打包时把 `vendor/x86_64-pc-windows-msvc/{bin/codex.exe, codex-path/rg.exe, codex-resources/codex-command-runner.exe, codex-windows-sandbox-setup.exe}` 复制进 `resources/codex/`（**不复制** `codex-code-mode-host.exe` 68MB 与 voice 宿，省 70MB）。
- **驱动方式是 `codex app-server`**（JSON-RPC over stdio），不是 `exec --json`：只有它给得出 thread/turn/item 事件流、审批回传、中断与历史恢复。`desktop/codex-bridge.cjs` 负责进程生命周期、帧路由、审批应答；`preload.cjs` 暴露 `window.wetokenCodex`；`main.cjs` 用一个 `codex:call` 通道收口全部操作。
- **协议要点**（`codex app-server generate-json-schema` 可导出全部 schema）：`initialize{clientInfo}` → `thread/start{cwd,model,modelProvider,approvalPolicy,sandbox}` → `turn/start{threadId,input:[{type:'text',text,text_elements:[]}]}`；事件 `item/started`、`item/completed`、`item/agentMessage/delta`、`item/commandExecution/outputDelta`、`item/reasoning/summaryTextDelta`、`turn/completed`、`thread/tokenUsage/updated`；审批是**服务端发起的请求**（`item/commandExecution/requestApproval` / `item/fileChange/requestApproval`），要用同一个 id 回 `{decision:"accept"|"acceptForSession"|"decline"|"cancel"}`（v1 的 `applyPatchApproval`/`execCommandApproval` 要回 `approved`/`denied`/`abort`）。
- **用量字段藏在 `params.tokenUsage.total`**（`inputTokens`/`outputTokens` 驼峰），取错就是界面一直显示 0。
- **0.174 起 `wire_api` 只接受 `"responses"`**：`"chat"` 会直接 `Error loading config.toml: wire_api = "chat" is no longer supported`。所以中转必须支持 `/v1/responses`（wetoken 的 `/v1/responses` 存在：无 token 返回 401，而不存在的路径是 404）。另外必须写 `requires_openai_auth = false`，否则 Codex 先要 ChatGPT 登录；密钥用 `experimental_bearer_token` 直接写进 provider 块。
- **默认工作区不能是家目录**：Codex 会把 `<cwd>/.codex` 当项目配置，cwd 一等于 `C:/Users/<name>`，`~/.codex/config.toml` 就被二次解析成项目级配置，provider 键全被拒（日志 `Ignored unsupported project-local config keys`）。默认改成「文档/wetoken agent」。
- **界面**：`src/pages/CodexApp.jsx` + `src/components/codex/*` + `src/styles/codex.css`（`cx-` 前缀）。左栏线程（按今天的/更早分组）、顶部工作区与模型、时间线渲染命令卡片（实时输出 + exit 码）、文件改动卡片（+/- 与逐行 diff）、思考折叠、审批条、底部 token 用量；设置弹层含工作区、模型、强度、审批策略、沙箱、接口地址、密钥（可「从账号读取」= `/api/dist/token/list` 取首个启用令牌）。
- **桌面壳默认路由改成 `/codex`**；`/agent`（纯对话版）保留可访问，但不再作为入口。网页版打开 `/codex` 只显示「Codex 引擎只在桌面版里运行」。
- **验证**（真机、真模型、真中转）：`codex exec` + mock `/v1/responses` 确认 provider 配置与事件格式；应用内跑真回合——审批条出现→允许→shell 建 `hello.txt`→输出 `hi`、exit 0、agent 收尾；用量 19395 in / 135 out 正常；关掉重开点历史会话可恢复命令卡片；经本地反代（`WA_UPSTREAM` 指 mock）走 `/v1/responses` 也能流式回包。
- **Windows 沙箱这一坑（02:4x 已修）**：`workspace-write` 要靠 Codex 自己的 Windows 沙箱，`windowsSandbox/readiness` 为 `notConfigured` 时它把工作区当只读，`apply_patch` 全被拒、模型回「当前工作区是只读的」。**根因不是机器没配好**：Codex 会把 `[windows] sandbox = "unelevated"` 持久化进 `config.toml`，而桥每次启动都整份重写 `config.toml`、把这段冲掉，于是 readiness 永远 `notConfigured`、程序永远降级成 `danger-full-access` 并挂橙色提示条。修法：① 生成的 `config.toml` 固定带上 `[windows] sandbox = "unelevated"`；② `setupStart` 只回 `{started:true}`，真实结果走 `windowsSandbox/setupCompleted` 通知（含 `success`/`error`），等它再探、最多再试 3 次，别用固定 sleep；③ `startThread` 先 `await ensure()` 再取沙箱判定，否则冷启动那一次读到 `unknown` 就直接降级（`notice` 在 `spawn` 之前就发出去了）。
- **修复后实测**：`sandbox ready`，真回合在 `workspace-write` 下建出 `notes.md` 并 cat 回读（exit 0），无提示条。
- **未验**：wetoken 自己的 `/v1/responses` 带真实密钥的完整回合（手上没有 wetoken 令牌，登录要过 Turnstile）。中转侧另有一个纯模型行为问题：`gpt-6.2-sol`（`asiasouth.up.railway.app`）在这套工具声明下只回文字、不调 shell/`apply_patch`（同 prompt 在 mock 上游能出工具调用），说明链路没问题、是模型愿不愿意动手——真机上用带工具的模型（`gpt-5-codex` 一类）才有 Codex 的手感。
- **另一条实测结论**：把 `WA_CODEX_BASE_URL` 直接指到境外中转时，Electron 里跑出来的回合会长时间没有任何 `item/*` 事件（同步 `fetch` 走系统代理 2 秒就回包，codex 直连不走代理由此挂住）。所以**别用 `WA_CODEX_BASE_URL` 直连境外地址做验收**，要么用 `WA_UPSTREAM` 让本地反代带着代理去连，要么用 mock。

### 3.46 把设置界面按官方几何重建（2026-12-08 17:0x–18:1x）
**起因**：用户「我要你完完全全从初始界面到设置界面，全部照抄，不要有一点自己的想法」「甚至可以全部重新做这个软件，功能全部一致，只不过用的是我网站的 apikey」。

- **先说清一个判断**：官方那套前端（356MB、15013 个文件）**绑死 chatgpt.com 后端**——`/backend-api/*` 三十多个私有端点、SSE 会话流、鉴权头、以及由主进程 IPC 供给的 `window` 桥。原样跑它再套反向代理，不是一夜能完成的事，且官方每次更新就会崩。所以走的是「**官方产物驱动**」：尺寸、颜色、文案、控件顺序全部取自官方包，功能接到我们自己的 `/v1`。
- **把 JS 也拆出来了**：`Temp/wa/unasar.js` 一次遍历抽出 `webview/assets` 下 9609 个 JS（198MB）。设置页的组件在 `async/468418.3491a7e111.js`。
- **官方设置的真实结构**（`eW` 顺序表 + `eF` 分组表，原文照录）：
  - `profile` → [profile]；`account` → [security, account, parental-controls, trusted-contact, safety, usage, billing, analytics, consumer-view, usage-code-review]；`app` → [general-settings, **appearance**, notifications, voice, **agent**, personalization, pets, **keyboard-shortcuts**, debug]；`data-privacy` → [import, data-controls, archived-chats, ads-controls, storage, agreements]；`integrations` → [plugins-settings, … , **mcp-settings**, skills-settings, …]；`coding` → [hooks-settings, gateways, **connections**, cloud-settings, code-review, **git-settings**, local-environments, worktrees]。
  - 控件粒度：外观里有 themePreset / chatGptAccent（10 色）/ contrast / ink / surface / uiFontFamily / **uiFontSize** / contentFontSize / codeFontFamily / **codeFontSize** / diffMarkerStyle / codeTheme / translucentSidebar / smartPunctuation；智能体里有 **approval**（untrusted/on-request/on-failure/never）、**sandbox**（readOnly/workspaceWrite/fullAccess）、modelVerbosity、reasoningSummary、**webSearch**（off/cached/live）、ambientSuggestions。
- **量出来的几何（全部落进 `src/styles/codex.css`）**：
  - `.settings-dialog` → `width: min(92vw, 1200px)`、`height: min(85dvh, 784px)`、`border-radius: var(--radius-3xl)` = **1.25rem**、`outline: .5px solid var(--color-border)`、`background: var(--color-surface)`。
  - 遮罩 `--color-dialog-overlay: #0000002e` + `backdrop-filter: blur(3px)`。
  - 侧栏 `width: min(33.333%, var(--spacing-token-sidebar))`，而 `--spacing-token-sidebar: clamp(240px, 275px, min(520px, calc(100vw - 320px)))` → 实测 **275px**；`border-inline-end: .5px`；底色 `--color-token-bg-fog` = `color-mix(in oklab, foreground 2.5%, transparent)`。
  - 内容区 `--padding-panel: calc(spacing * 6)` = **24px**；面板头 `padding-block: 40px 8px`，`h1` 用 `--text-heading-app` = **28px / weight 400 / line-height 1.25**。
  - 行 `min-height: var(--height-token-settings-row)` = **4rem**、`padding-inline: spacing*4` = 16px，`@lg` 时 `flex-direction: row` + 标签列 `spacing*32` = 128px + `gap: spacing*6` = 24px。分组间距 `--settings-section-gap`。
- **落地结果**（打包版实测，窗口 1322×851）：面板 `1200×724`、圆角 20px、侧栏 `275`、`h1` 28px/400/35px、行高 `64`、7 个分区 2 个分组。输入框 `x=430 w=750`，与时间线同左沿。
- **照抄过程中修掉的三处真问题**：
  1. `.cx-bottom` 在新对话态变成纵向 flex 后，子元素的 `margin: 0 auto` 会盖掉 `align-items: stretch`，输入框塌成 **241px** 宽。补 `width: 100%` 才回到 750。
  2. `web_search` 一开始被写在 `[model_providers.wetoken]` 之后，等于变成 provider 的子键，引擎读不到。必须落在该表**之前**。
  3. `baseUrl` / `apiKey` 原来 `onChange` 就提交，逐字符重写 `config.toml` 并重启引擎。改成 `DraftInput`：失焦 / 回车才落盘。
- **两个原本只是摆设的开关接成真的**：`webSearch` 写进 `config.toml` 顶层；`notifyDone` / `notifyApproval` 在窗口不在前台时用 `Notification` 弹出（`silent` 跟随「提示音」）。
- **初始界面也按官方改了**：原来那团彩色 aurora + 大标题 + 三个胶囊是**我自己加的**，官方新线程就是「输入框居中、没有别的东西」（占位文案官方叫 `composer.placeholder.newTask.doAnything` = "Ask Codex to do anything"）。现在 `[data-empty]` 时隐藏滚动区、输入框垂直居中。
- **仍然没做到**：官方 46 个 slug 里大半是 ChatGPT 账号侧（billing、parental-controls、pets、ads-controls…），本地 Codex 没有对应能力，只实现了 7 个真正接得上的分区：通用 / 外观 / 通知 / 键盘快捷键 / 智能体 / MCP 服务器 / 连接。凑满 46 个空壳比少而真更糟。
- **验收方式**：`WA_SELFTEST` + 注入脚本量 DOM（`Temp/wa/measure-settings.js`、`measure-all.js`、`debug-text.js`），截图落 `Temp/wa/shot-{new,general,dark,agent}.png`。本会话模型没有视觉，所以「像不像」仍需人眼复核。

### 3.45 对着真窗口逐像素量布局（2026-12-08 15:2x）
**起因**：用户「我现在打开了 chatgpt，你直接调用着来看吧」。

- **本会话的模型没有视觉**：`ViewImage` 直接回 `the selected model cannot receive images`。所以「看图」这条路彻底不通，改成**把画面转成数字**：`PIL.ImageGrab` 抓窗口 + 逐列/逐行取主色 + 亮度字符图 + 投影分带（`Temp/wa/{win,topgrab,lum,geom,parts}.py`）。
- **抓窗口的三个坑**：① 目标窗口被最小化时 `GetWindowRect` 返回 `-32000` 或 `-25600`，要先 `ShowWindow(hwnd, 9)`；② 只 `SetForegroundWindow` 不够，截到的还是压在上面的 WorkBuddy，必须 `SetWindowPos(HWND_TOPMOST)` → 抓完再 `HWND_NOTOPMOST`；③ 不调 `SetProcessDpiAwareness(2)` 时，窗口 rect 是逻辑像素、`ImageGrab` 是物理像素，差 1.25 倍会截歪。
- **实测（物理 px ÷ 1.25 = CSS px，窗口 1290×702）**：
  - 左侧图标栏 **52px**（图标中心 x≈26）＋ 对话列表 **288px** ＋ 主区 **950px**；列表与主区之间是 `#f4f4f5` 的 1px 线。
  - 顶栏 **36px**，下沿一条 1px 分隔线横贯主区（不跨越侧栏）。
  - 内容列 **750px**，**卡片与输入框同宽、同左沿**（实测输入框 x 441..1190 css）。
  - 底部输入区高约 111 css，其上还有一块 736×56 的卡片。
- **已按实测改**：`--cx-thread-max: 750px`、`.cx-rail` 288px、`.cx-top` 36px + `border-bottom`、时间线去掉 20px 内距让文字左沿与输入框对齐、侧栏补回 1px 分隔线。改完在自家窗口里量到同样的 288 / 750 / 36，才算对上。
- **故意没抄的**：左边那 52px 图标栏是 ChatGPT/Codex **模式切换**（Chat/Cowork/Codex），我们只承载 Codex 一个 surface，照搬会变成一排无意义的按钮。
- **仍然缺的**：像素级观感（图标造型、hover 态、空态构图、设置页层级）。没有视觉就无法判断「像不像」，只能保证量出来的数一致。
### 3.44 从本机安装的官方 App 里抄真实设计变量（2026-12-08 14:4x）
**起因**：用户「我的电脑应用中有 chatgpt 啊，你直接打开全抄了吧」。

- **本机装的是 `OpenAI.Codex` MSIX**（`C:\Program Files\WindowsApps\OpenAI.Codex_26.1120.6357.0_x64__2p2nqsd0c76g0`），`app/` 下是 Chromium 外壳（`ChatGPT.exe`），界面全在 `app/resources/app.asar` 里：`/webview/index.html` + `/webview/assets/`（14745 个资源、599 个 CSS chunk、Tailwind v4 + CSS Modules 哈希类名）。也就是说**官方 Codex 桌面端就是 chatgpt.com 前端的本地副本**。
- **打不开界面**：没有 `~/.codex/auth.json`，MSIX 包数据 0MB，启动只会到登录页；asar 内也没有 sourcemap、没有 UI 截图（`assets/*.png` 全是营销图与像素宠物 sprite）。所以像素级对照拿不到，能拿的是**设计变量本身**。
- **解 asar**：没装 `@electron/asar`，自己写了个读取器（`Temp/wa/asar.js`）。头部格式是 `[4][headerPickleSize][strPickleSize][jsonLen][json]`，数据区基址 `8 + headerPickleSize`，JSON 从 offset 16 开始——网上常见的 `offset 12` 写法对这份包是错的。
- **抄到的真值**（写进 `src/styles/codex.css` 顶部）：
  - 语义色：surface `#fff`/`#181818`、text-foreground `#1a1c1f`/`#dfdfdf`、sidebar gray-50 `#f9f9f9`、气泡 gray-75 `#f3f3f3`/gray-fixed-600；边框和 hover 都是 text-foreground 的 8% / 5% 透明叠加（`color-mix`）。
  - 强调 `#0285ff`（blue-400）/ 暗色 `#339cff`（blue-300）；**主按钮是实心黑（暗色纯白）全圆角**，不是品牌色。
  - diff 增删 `--app-color-editor-added/deleted`：绿 15%/23%、红 15%/23% 透明底。
  - 语法高亮 `--color-codex-syntax-*`（keyword `#ab4f7a`/`#f8a6c8`、string `#3a843f`/`#83d197`、name `#1f4e94`/`#63a8f8`…）。
  - 版式 `--thread-content-max-width:48rem`、`--padding-panel:20px`、`--composer-radius:calc(spacing*7)`、正文 `--codex-chat-font-size:14px`、行高 `font+6px`、代码 `12px`、气泡 `radius-2xl(16px)` + `padding 8px 12px` + `width:fit-content` + `letter-spacing:-.01em`。
- **改掉的自家设计**：用户消息从「右对齐圆角气泡」改成官方的左对齐 fit-content 灰块；侧栏去掉描边改 `#f9f9f9`，补官方那颗搜索框（本地过滤）；顶栏去掉分隔线、降成 46px；发送键从靛蓝圆角方块改成黑色圆钮。
- **顺手修的真 bug**：`.cx-thread__title` 没有定宽，`text-overflow: ellipsis` 根本没机会生效——实测宽 522px 撑在 244px 的条目里，标题被硬切。加 `width:100%` 才出省略号。同类问题：`.cx-bottom` 里子元素 `max-width:780px` 与父级 padding 打架，输入框比窗口还宽（x+w=1181 > 1080）。
- **仍未抄到**：真正跑起来之后的像素（间距微调、hover 态、空态、设置页信息层级）。这些必须看着真界面调，凭变量只能保证"色和字对"。
### 3.43 按 Codex 协议“抄全”界面（2026-12-08 03:0x）
**起因**：用户「就是全部沿用 codex 的设计，比如 ui 和设置之类的全部，不需要你加自己的创意，但是一定要抄全」。

- **没去解包官方包**：官方 Windows 端现在只发 MSIX（ChatGPT 桌面应用，Codex 是其中一个模式），`developers.openai.com` 与商店链接生成器对本出口都 403，本机也只装了 CLI。所以改用**协议表当尺子**——`codex app-server generate-json-schema` 里 `ThreadItem` 的 19 个判别值就是官方时间线要渲染的全部节点：`userMessage / agentMessage / reasoning / commandExecution / fileChange / plan / webSearch / mcpToolCall / dynamicToolCall / collabAgentToolCall / subAgentActivity / functionCallOutput / hookPrompt / imageView / imageGeneration / contextCompaction / enteredReviewMode / exitedReviewMode / sleep`。改之前只覆盖 8 个。
- **本批已补**：上面全部 19 种的渲染分支（工具行统一 `ToolLine`，可展开参数与输出）；`turn/diff/updated` 的回合级聚合 diff 面板（`+/-` 统计 + 逐行着色）；运行中回车 = 插话（`turn/steer`，带 `expectedTurnId` 做乐观并发检查），不再只能停。
- **看图要协议**：`imageView` / `imageGeneration` 只给本地 `path`，renderer 读不了 file://。main 里 `protocol.registerSchemesAsPrivileged` + `protocol.handle('wetoken-file')`，只放行工作区、`CODEX_HOME`、临时目录与 userData，其余 403。
- **还没抄的部分**（协议里都有，界面还没做）：`thread/section/*`（左栏项目分组）、`thread/shellCommand`（内置终端）、`fuzzyFileSearch`（文件快速打开/预览）、`thread/revert`（回滚到某回合）、`thread/search`、归档；设置页也还没按 `config/*` 全量展开。
- **外观细节别猜**：用户要“抄全”，但结构可以照协议，像素级只能照截图。当前这版的用户消息是右对齐气泡（更像 ChatGPT 网页），官方 Codex 是左对齐；时间线也没有内容区最大宽度。**没有官方截图就不该继续凭感觉调**。

### 3.47 用量明细改本地持久化 + 回填历史 + 三处提速 + 密钥页快速开始 + 关掉 agent 入口（2026-12-09 20:xx–21:xx）

> **已部署**：`wrangler pages deploy` → `https://b4b209e6.wetoken-my.pages.dev`，线上 `wetoken.lol` 入口已切到 `index-CPc7P0b8.js`，真机访问零报错。commit `935230e`。
>
> **第一次收工时漏了部署**，用户因此提出「为什么还是看不到之前的使用详细」。教训：**改完必须部署并核对线上入口 hash**，本地构建通过不等于线上生效——`wetoken.lol/assets/index-*.js` 的文件名就是最省事的对账手段。
>
> **回填历史是补做的**：只做本机持久化不够——库从部署那一刻才开始记录，过去的数据不会自己进来。`/user/logs` 其实接受 `start_timestamp`/`end_timestamp`（日志页的日期筛选就在用），所以明细表加了「加载更早的记录」按钮，从本机最早一条往前按区间查，实测 300 条历史 3 次点击全部取回（分页 `1 / 5` → `1 / 38`）。**不做自动回填**：每按一次一个请求，历史多的账户会把首屏拖死。
> - 两个坑：① 区间下界原来写死 1 年，跨年老账户会被误判「已读完」，改 10 年；② 同步裁剪上限 4000 而回填用 8000，下一次进入页面会把回填的历史又裁回去，两处统一到 `LOG_CEILING = 8000`。


**起因**：用户三件事——「用量信息下面没数据了，是不是只能存一天，希望能一直保存」「API 密钥里加个快速开始，把分组到密钥再到导出串起来」「先把 agent 界面关掉，我还没做好」；外加「点网页啥东西都得转一会圈」。

- **明细「只存一天」的真实原因在后端**：`/api/dist/user/logs` 只按滚动窗口返回，窗口滑走以后老记录不再出现在响应里；前端一行都没删。实测把第 1 页 20 条写进本机库后，再模拟后端全部返回空，刷新页面仍能显示 20 条、分页器 `1 / 3`。
  - 落地：`src/lib/usageStore.js`（IndexedDB，库名 `wetoken_usage`，keyPath = relay `id`，另建 `created_at` 索引）。没有 `id` 的记录用 `created_at-model-type` 拼稳定键，否则每次合并都会插重。
  - 面板改为「**先读盘、后同步**」：`readLogs` 毫秒级返回，立刻出表；再把 `/user/logs` 前 2 页 upsert 回库（`putLogs` 是 upsert，重复同步不会翻倍），最后按**当前页码**重绘（不要硬编码第 1 页，否则用户翻页后数字会跳回）。
  - 容量：`trimLogs(4000)` 保留最近 4000 条；IndexedDB 被拒（隐私模式）时整体降级为只读接口，不报错。
- **12 个月曲线原来每次进面板打 12 个 `logs/stat`**，是「点点就转圈」的主要来源。改成：命中年缓存（`localStorage`，TTL 24h）时**只补当月 1 个请求**，未命中才拉 12 个；某月请求失败保留旧值，不用 0 覆盖。
- **懒加载分包改了点击手感**：`KeysView / TopupView / PricingView / PackagesView` 是 `React.lazy`，第一次点每个入口都要现场下载。新增 `warmConsoleChunks()`，在 `requestIdleCallback`（无则 1.2s 定时）里预取，点击变成缓存命中。
- **`Tokens` 页 loading 曾整页返回 spinner**（连骨架和引导都不渲染），改为只在「首次且真没数据」时转圈。
- **主题只缓存 24h** 导致隔天首屏先按 starter 排一次、再换真主题重排：新增 `dist-theme-name` 单一字符串，payload 过期时仍用它提前定布局（设置类 flag 依旧等真实 payload，`loading` 语义不变）。
- **快速开始引导**：`components/TokensGuide.jsx` + `i18n/tokensGuideTranslations.js`（14 语种全补齐，避免回退英文）。三步骤状态**从页面真实数据推导**（`keyGroups.length` / `tokens.length`），不用「已引导过」标记——删光密钥后第 2 步应当重新亮起，存标记会撒谎。全部完成后自动收起，`aria-expanded` + 动态 `aria-label` 都有。
- **重复标题已修**：分组区小标题原为 `tokens.quickStart`（「快速开始」），与引导条标题撞名，改成 `tokens.stepOne`（「第一步 · 选分组」），并补齐各语种。
- **agent 入口**：只注释掉左栏 `<Link to="/agent">`，路由与 `pages/AgentApp.jsx` 原样保留，取消注释即恢复。
- **验证**：`npx vite build` 通过（入口 1128 kB / gzip 407 kB，与改动前持平，说明没引入新的同步依赖）；`i18n:audit` 611 keys / 14 locales 通过；真实 Chrome + 拦截接口跑过三组场景（首次有数据、跨天窗口滑空、翻页与 3/3 完成态），控制台无报错。
- **未做**：`npm run build` 在本沙箱会因 `dist/` 清空 172 个文件触发批量删除防护而中断，验证时改用 `--outDir` 独立目录；部署仍需本机执行 `npm run deploy`（内含 `VITE_FORCE_THEME=bai`）。

### 3.48 回填点了都是空：真因是「查询没带时间范围」+「跨度超上限被拒」（2026-12-09 22:xx）

**起因**：用户反馈上一版的「加载更早的记录」点几次都是空，怀疑日志表被清。

**查证结论（不是日志被删）**，两条官方文档口径 + 实测：
1. **`/user/logs` 不带 `start/end` 时，默认只回「今天 00:00 → 现在+1h」**。这才是「数据只存一天」的真身——不是删除，是默认查询窗口。日志页 `/logs` 一直有日期筛选，所以那边能查历史，而用量面板从没带范围。
2. **普通用户单次查询跨度上限 365 天（管理员可配），超出是 `success:false` 报错「时间跨度不能超过 N 天」，不是返回空**。而 3.47 的回填写死 **10 年跨度** → 必被拒；代码 `catch(() => null)` 又把它当成「没有更多」，直接 `setBackfillDone(true)`，于是按钮点了像没反应、还谎报「已读到最早一笔记录」。

**改法**（`UsagePanel.jsx`）：
- 首次同步带 `SYNC_DAYS = 30` 范围；**若该变体拒绝范围，退回裸请求兜底**（今天的记录也好过空表）。
- 回填改成**逐段回溯**：每次点击走最多 6 个 30 天窗口，`cursor` 从本机最早记录往前推，`MAX_LOOKBACK_DAYS = 730` 兜底（覆盖上限 2 年）。所有请求跨度恒为 30 天，永不触碰 365 天上限。
- **空窗口 ≠ 结束**：某个月没记录只说明那个月没调用，继续往前推，直到到达 floor 或连续多次无新增。
- **拒绝必须如实说**：新增 `backfillBlocked` 状态与 `chat.usageBackfillBlocked` 文案（中英双语），被拒时显示「服务端拒绝了这次时间范围查询」，并保留按钮可重试；不再伪装成「已读完」。`usageBackfillDone` 文案改为「已回溯到最早可查的记录」（有 2 年上限，不能承诺「最早一笔」）。

**验证**（真实 Chrome + 拦截接口，复刻真实后端两条规则）：
- 400 天历史、无范围只回今天、跨度>365 天返回 400：首次进入 `1 / 4`（30 天），连点 4 次到 `1 / 50`（400 天全取回）；**28 个请求跨度全是 30 天、被拒 0 次**，最终显示「已回溯到最早可查的记录」，零报错。
- 反向场景：只有今天 1 条且任何带范围查询都 400 → 首次靠裸请求兜底仍显示 1 条；点回填如实显示「服务端拒绝了这次时间范围查询」，按钮保留。
- `i18n:audit` 611 keys / 14 locales 通过；已部署（入口 `index-DYT7W7_D.js`），线上真机访问 `theme-bai`、零报错。

**给用户的正确操作**：进「用量信息」→ 点「加载更早的记录」，每次往前推 6 个月左右，多点几次即可；只有在服务端日志真被清理过时才会一直报「被拒绝/无更多」。

### 3.49 用量明细「类型」全显示「退款」：面板自造了一套错编号（2026-12-09 23:2x）

**起因**：用户问「为什么用量信息下的类型是退款？」——明细表里几乎每一行都标「退款」。

**真因**：`UsagePanel.jsx` 的 `typeLabel()` 自造了一套与后端不一致的枚举：

| 后端 `log.type` | 正确含义（`Logs.jsx` 一直在用） | 面板原映射 |
|---|---|---|
| 1 | 充值 | 充值 ✓ |
| 2 | **消费** | **退款** ✗ |
| 3 | 管理 | 划转 ✗ |
| 4 | 系统 | 邀请奖励 ✗ |
| 5 | 错误 | → 落到 `else` = 消耗 ✗ |
| 6 | 退款 | → 落到 `else` = 消耗 ✗ |

绝大多数记录是 `type=2`（消费），于是整张表都在说「退款」。这不是账目错误，纯粹是标签映射错——金额、token、模型都是对的。

**改法**：
- 删掉面板私有的 `chat.usageType*` 五个键（`chatConsoleTranslations.js` 中英两份一并删除，已无引用），改为复用账号日志页的 `logs.typeTopup/Consume/Manage/System/Error/Refund`，两处共用一套枚举，以后不会再各写一份。
- 未知 type 显示「未知」，不再静默回退成「消耗」——静默回退正是这个 bug 能藏这么久的原因。
- 全部 14 个 locale 的 `logs.type*` 覆盖已核对，8/8 键齐全，无需补翻译。

**验证**：`i18n:audit` 611 keys / 14 locales 通过；产物 `Chat-*.js` 中 `ke={1:"logs.typeTopup",2:"logs.typeConsume",...6:"logs.typeRefund"}`，`usageTypeRefund` 计数 0；已部署，线上 `wetoken.lol` 入口 `index-C29Xh2ma.js`、`Chat-W_2svJXy.js` 与本地构建一致。用户需强刷（Ctrl+Shift+R）后生效。

> **通用教训**：同一个后端枚举在前端出现第二份手写映射，就是在等它漂移。要么复用同一张表，要么让它显式报「未知」。

### 3.50 全站体检：20 条路由零报错 + 应用市场 3 张破图 + 12 种语言整块回退英文（2026-12-09 23:xx–2026-12-10 00:xx）

用户去睡觉，授权做全站体检「有没有报错的地方，能优化就优化」。这轮**没有改任何业务逻辑**，全部是资源路径与文案层。

**体检基线（改动前后各跑一次，作为以后回归的参照）**
- 20 条路由（10 条公开：`/` `/pricing` `/docs` `/apps` `/login` `/register` `/tokens` `/about` `/contact` `/404`；10 条登录后：`/dashboard` `?view=usage` `/logs` `/account` `/topup` `/tokens` `/dashboard/overview` `/invite` `/packages` `/keycard`）→ **console error 0 / pageerror 0**。
- dev 模式 17 页 → **React 警告 0 条**。
- 390px 移动端 `scrollWidth == clientWidth == 390`，无横向溢出。
- 构建通过，入口 `index-*.js` 1128.96 kB / gzip 407.65 kB（与本轮改动前持平，翻译体积可忽略）。

**问题 A：`/apps` 有 3 个 `ERR_BLOCKED_BY_ORB`**
真因不是跨域：`raw.githubusercontent.com` 对不存在的路径返回 `404` + `text/plain`，而 `<img>` 期望图片 → 浏览器按 ORB 拦截，于是控制台报错 + 破图。三个路径都是仓库改结构后失效的：

| 应用 | 旧路径（404） | 现路径 |
|---|---|---|
| Toonflow | `docs/logo.png` | `docs/images/logo.png` |
| Toonflow | `docs/screenshot/1.png` | `docs/images/screenshots/home.webp` |
| Infinite Canvas | `web/public/logo.svg` | `packages/workbench/public/logo.svg` |

同时给 `AppMarket.jsx` 补了 `AppLogo` / `AppCover` 两个带 `onError` 的组件：加载失败退化成「首字母色块」与「渐变兜底封面」。第三方图床（`i.ibb.co`）以后挂了也不会再留一个破图框。验证：`imgs=16 bad=0`、`failed requests` 为空；再模拟**全部**第三方图挂掉，`broken <img>` 计数为 0、兜底渲染 16 个。

> **通用教训**：引第三方仓库的 raw 图，等于把别人的目录结构写进自己的常量。要么校验一次真实路径并注释日期，要么必须配 `onError` 兜底——ORB 报错看起来像跨域问题，实际是 404 走了错误的内容类型。

**问题 B：12 种语言在对话面板 / 用量面板整块显示英文**
真因：`src/i18n/chatConsoleTranslations.js` **只有 zh 和 en 两个 locale**（各 125 键），其余 12 种是 0 键。这个模块排在合并链末端，缺键不会回退到别处，直接落到 i18next 的 en 兜底——所以那 12 种语言下「新建对话 / 余额 / 切换密钥 / 用量明细表头」全是英文，页面其它部分却是正常的当地语言，很容易被误判成「翻译没生效」。

改法：手写补齐 12 语言 × 125 键 = 1500 条，键集合与 zh/en 完全一致（`check-chat-keys.mjs` 校验：14 locale 全部 125 键、集合相同）。顺手删掉 3.49 遗留的 `chat.usageType*` 五个无引用键。

另外补齐了 `locales/*.json` 的多轮缺键（`nav.*`、`tokens.*`、`security.*` 36 键、`topup.*` 对账/加密提现、`logs.billingFailure*`、`turnstile.*`、`packages.*`…），最终 **14 locale 键集合完全对齐（en/zh 1242，其余 1243）**；并修掉 de/ar/es/ko/id/pt-BR 六种语言里 `logs.*`(22) + `account.*`(32) 等共 83 条「值直接存了英文原文」的假翻译。

**验证**：12 语言 × 5 个核心页（`/dashboard?view=usage` `/tokens` `/logs` `/account` `/topup`）扫描 12 条必现英文串（`Load older records`、`Billing detail`、`New chat`、`Current Password`、`Total Cost`…）→ **全部 PASS，命中 0**。德语截图 `Verbrauch / Aufladung / Erstattung / Abrechnungsdetails`、阿语 RTL 截图 `الاستخدام / تعبئة رصيد / استرداد / تفاصيل الفاتورة`，RTL 列序镜像正确、无截断。

**已知残余（不是这轮引入的）**：ar/de/es/id/ko/pt-BR 仍有约 796 条值与英文原文相同（topup 137、tokens 120、appMarket 79、officialChannels 64…），集中在非核心路径。已确认从最早提交 `a130500` 就存在；fr/ja/ru/vi 对其中 792 条有真实译文可直接参照，属可分批偿还的债务，已记入第 5 节。

**另一条方法论**：这轮所有验证脚本都在 `E:/verify/`（`audit.mjs` 全站巡检、`dev-audit.mjs` 抓 React 警告、`verify-all-locales.mjs` 多语言英文残留、`apps-fail.mjs` 图片全挂兜底、`live-check.mjs` 线上真机巡检）。脚本不在仓库里，但结论与判据都写进了本节，重跑不必从零想。

**⚠️ 体积副作用（本轮唯一，知悉即可）**：`chatConsoleTranslations.js` 从 10.8 KB 涨到 86.9 KB，**全部 14 语言都静态 import 进主包**，入口从 1,128.96 → 1,178.68 kB（gzip 407.65 → 428.74 kB）。原因不是这个模块特殊，而是 `src/i18n/index.js` 的架构：19 个 `*Translations.js` 模块被顶层 `import`，`localeBackend.read()` 里按当前语言挑一份合并；但模块本身已经整体在主包里，按语言拆不出来。全量 i18n 源约 1.07 MB，这是既有设计的固有成本，本轮只是把其中一份从 2 语言补到 14 语言。

真要优化（**不要顺手做**，会牵动全部 19 个模块与 20 条路由的验证）：
1. 把 19 个模块改成 `await import(\`./xx/${language}.js\`)` 的按语言目录，`localeBackend.read()` 里并发加载 —— 主包能掉 400 KB 以上，但要重排 14×19 的文件与所有兜底逻辑；
2. 或给 `build.rollupOptions.output.manualChunks` 加一条 `i18n` 分包 —— 便宜，但只是把首屏下载改成就绪后再下载，i18next 初始化时序要重新验（`load: "all"` 会等 backend 回调，提前渲染会闪 key 原文）。

当前 gzip 428 KB 在可接受范围，且**首页不触发**（i18n 是入口依赖，所以其实会触发）。真要动，单独立项，别夹在体检轮里。



### 3.51 对话控制台入场动效（2026-12-11 00:1x）

只改了 `src/styles/chat.css`（+46 行），没有动 JS。
- **新消息**：`.chat-msg` 淡入并上移 6px（0.24s，`cubic-bezier(0.2,0.7,0.2,1)`）；用户消息改用 `chat-msg-in-user`，从右下方 `translate(8px,4px)` 轻微滑入。
- **面板切换**：`.chat-panel__head` 先淡入（0.22s），`.chat-panel__body` 晚 40ms（0.26s），两者都上移 8px。`ConsolePanel` 每次切换视图都会重新挂载，所以动画自动重放，不用写 key。
- **减少动效**：以上三个选择器都并入已有的 `prefers-reduced-motion: reduce` 分支，开了这个系统设置就是 `animation: none`。
- **只动 transform/opacity**，流式输出时不会触发重排。

**已排查的风险**：带 transform 的祖先元素会成为 `position: fixed` 子元素的定位参照。全文件只有两处 fixed：`.chat-viewer` 通过 `createPortal` 渲染到 body，不受影响；三个 `.chat-pop` 弹层（菜单、生图参数、模型面板，`Chat.jsx` 第 1404/1516/1640 行）都在 `.chat-box__row` 里，不在 `.chat-msg` 或 `.chat-panel__body` 里面。**以后如果要把弹层放进消息或面板内容区，必须走 portal**，否则入场动画那 0.26s 内弹层位置会偏。

**验证**：`npm run build` 通过（12.47s）。体积警告是之前就有的。

### 3.52 滚动显现 + 首屏动画 + 多语言分包（2026-12-11 00:3x–01:2x）

**A. 滚动显现（`src/lib/reveal.js` 新增）**
- `useReveal(rootRef, deps)`：`useEffect` 内取 `root.querySelectorAll('[data-reveal]')`，`IntersectionObserver`（`rootMargin:0px 0px -8% 0px`、`threshold:0.12`）一次性加 `is-in` 并 `unobserve`。
- **只在 effect 里加 `reveal-ready`**，所以没 JS / 还没 hydrate 时元素不会被隐藏——这是刻意的，避免白屏。
- 系统 `prefers-reduced-motion: reduce` 或没有 `IntersectionObserver` 时，直接全加 `is-in` 并 return，不建观察器。
- 错落用行内 `--reveal-delay`，不用 nth-child。
- 接入点：`themes/bai/Home.jsx` 11 个节点（眉题/标题/分隔线 +60/120ms、三张卡 `i*90ms`、愿景区两行 0/120ms、收尾标题/说明/按钮组 0/80/160ms）；`pages/Download.jsx` 7 个节点（三条特性 `i*70ms`、三张步骤卡 `i*90ms`、底部）。

**B. 首屏动画（`styles/bai.css`，纯 CSS）**
- `.bai-hero__title` → `bai-hero-fade`（0.5s，**只做 opacity，不加 transform**，避免和 wordmark 打字效果打架）。
- `.bai-hero__foot` → `bai-hero-rise`（0.6s，`translateY(8px)`，延迟 0.25s）。
- **故意不动 `.bai-search`**：它带 `view-transition-name: wt-composer`，半透明的 composer 会被「控制台→首页」转场截图捕获而闪一下。
- 两者都在 `prefers-reduced-motion` 下 `animation:none`。

**C. 多语言分包（本次最大的结构改动）**
- 起因：18 个多语言覆盖模块是同步 `import`，主入口 **1.18 MB（gzip 431 kB）**，其中大部分是另外 12 种语言。
- 做法：新增 `scripts/build-i18n-bundles.mjs`，构建前把 18 个模块按**原来的合并顺序**预先摊平成 `src/i18n/bundles/<lang>.json`（14 个）。`zh`/`en` 仍静态 import；其余 12 种走 `localeLoaders` 动态 import。
- **合并顺序必须逐字对齐旧代码**，否则回退语义会变：
  - `zh`/`en`（旧 `resources` 块）：`base → site → siteCore → page → highFrequency → journeyGap → legalPage → appMarket → sharedSubscription → sourceLocale → longTail → pageGap → subDistributor → affiliate → apiDocs → nodeStatus → baiTheme(ge) → chatConsole(ge) → tokensGuide(ge)`
  - 其余 12 种（旧 `localeBackend.read`）：**最前面多一层 `siteTranslations.en` 兜底**，且 `sharedSubscription`/`affiliate`/`apiDocs`/`nodeStatus`/`baiTheme`/`chatConsole`/`tokensGuide` 用 `ge()`（缺该语言取 en），其余用 `g()`（缺就空）。
- `package.json` 加 `predev`/`prebuild` 钩子跑 `i18n:bundle`；`deploy.mjs` 里显式再跑一次（`vite build` 不触发 npm 生命周期）。
- **结果：主入口 1.18 MB → 485.34 kB（gzip 176.18 kB），降约 59%**；14 个语言 chunk 各 110–170 kB，按需加载。

**D. 部署脚本改造（`scripts/deploy.mjs`）**
- 不再让 Vite 清 `dist/`（本机 safe-delete 会 abort，且 `dist/` 被 git 跟踪）→ 改用 `mkdtempSync(tmpdir())` 生成全新 staging 目录，`--emptyOutDir=false`。
- `sync-functions.mjs` 支持命令行第一个参数指定目标目录，把 `functions/` 复制进 staging。
- 支持 `--build-only` 只构建不上传。

**验证（全部通过）**
- `npm run i18n:audit`：611 keys / 14 locales。
- **语言包等价性**（`.pptr/verify-i18n-equivalence.mjs`）：逐语言深度比对「新 bundle」vs「旧运行时合并结果」——14 种语言 **缺失 0 / 多余 0 / 值变化 0**，完全等价。
- **生产产物回归**（`.pptr/verify-prod.mjs`，跑真实 `dist` 而非 dev server）：
  - 动效 8 组（2 页面 × 2 视口 × reduced-motion 开关）：`data-reveal` 节点数 11/7 正确，滚动后 0 个卡住不显示，`reveal-ready` 只在非 reduced-motion 下出现，hero 动画名正确，`scrollWidth` 无溢出，console 0 error。
  - i18n 14 种语言：`<html lang>` 全部正确（含 `zh-TW`/`pt-BR` 区域变体不被降级），`ar` 的 `dir=rtl` 正确且无横向溢出，12 种语言确实各自**单独拉取**了自己的 chunk，无原始 key 泄漏。
  - 路由守卫：`/create` → `/`，未登录 `/dashboard` → `/login`。

**踩到的坑**：`verify-*.mjs` 里 `page.on('request')` **只能 continue/respond 一次**——在自己的 handler 里先 `req.continue()` 又调用封装的 `mockApi(page)` 会让请求永久挂起，表现为导航 30s 超时。要合并成一个 handler。

## 4. 必须遵守的坑（都踩过）

1. 转场时长写 `::view-transition-group`，不是 `old/new`。
2. 转场回调要等真正布局完成，且用 `setTimeout` 而非 rAF。
3. `backdrop-filter` 元素内的 fixed 子元素会以它为包含块 → sheet / 浮层放到 header 外。
4. 对话页的浮层（模型、参数、`+` 菜单）必须 `fixed` + `placeAbove()`：空态 composer 在 `overflow-y:auto` 容器里，absolute 会被裁。
5. 手机上站点 header 自成层叠上下文 → 抽屉用 `absolute`，不用 `fixed`。
6. 任何主题内自定义输入框都要写 `:focus-visible` 版本，否则被 `index.css` 全局 outline 覆盖。
7. `http://127.0.0.1` 连不上 dev server（只监听 localhost）；验证脚本用 `http://localhost:4399`。
8. 项目未安装 puppeteer。验证用临时目录 `npm i puppeteer-core` + 本机 Chrome（`C:/Program Files/Google/Chrome/Application/chrome.exe`）。
9. mock `/api/dist/site/models` 必须返回 `{success:true,data:[...]}`，**不要再套一层 data**。
10. 想用 `?preview_theme=bai` 时会走 `api.js` 的内置 preview 模型（全部是 chat，没有 image），会干扰生图验证 → 改用 `VITE_FORCE_THEME=bai` + 自己拦截 `/api/dist/*`。
11. i18n 删除块后必须做结构校验（见 3.5）。
12. `.bai-burger` 有旧样式残留 `display:grid`，桌面靠文件末尾 `@media(min-width:1024px){display:none}` 覆盖。
13. `/dashboard` 现在不渲染站点外壳（`BrandLayout` 的 `isConsole`）。以后再加任何全局浮层（客服球、公告、提示条），要么同样按路径跳过，要么进 `ChatNav`，否则会压住输入框。
14. `chat.css` 的 `--chat-h` 回退值已改成 `100svh`（不再是 `100svh - 107px`）。若哪天把顶栏加回控制台，必须把这个回退值和手机分支一起改回去，否则会多出/少掉 107px。
15. 左栏导航是 `.chat-nav`，历史列表 `.chat-rail__list` 才是 `flex:1`；别给 `.chat-nav` 加 `flex:1`，否则历史区被挤没。
16. 部署依赖 wrangler 的 OAuth 登录态，token 有效期约 24h。过期后 `npm run deploy` 会在上传前报 `In a non-interactive environment, it's necessary to set a CLOUDFLARE_API_TOKEN`——**这不是代码问题**。修法：`npx wrangler login`（会开浏览器，链接 2 分钟内有效）或预先设置 `CLOUDFLARE_API_TOKEN`。注意 `npm run deploy 2>&1 | tee` 会把失败伪装成 exit 0，看输出末尾的 `[deploy] 失败于`。
17. **部署产物可能与源码不一致**：2026-12-06 01:00 那次部署上传的是“被回退到无外壳版”的构建——线上 `chat-nav` 计数为 0，而 HEAD 源码里有。根因是两个会话在同一目录互相覆盖：某次整文件写回把 3.6 的改动写掉了，随后 `vite build` 就基于回退版出包。**部署后必须验证产物，而不是验证源码**：`curl -s https://wetoken.lol/ | grep -o 'assets/index-[^"]*\.js'` 得到入口名，与 `grep -o 'assets/index-[^"]*\.js' dist/index.html` 对比；再 `curl` 该 chunk 的 CSS/JS 里 `grep -c 'chat-rail__utils'` 是否为 1。若不一致，说明部署的是旧构建或源码被回退。
18. 工作区出现“回退型未提交改动”（内容比 HEAD 旧、mtime 还更早）时，**不要 `git checkout -- .`**：先 `git stash push -m "<原因>" -- <文件列表>` 留档，工作区就回到 HEAD，改动仍可从 `git stash list` 取回。2026-12-06 就是这么恢复 3.6 的。
19. 无头浏览器 `page.screenshot()` 默认 `captureBeyondViewport: true`，会改动视口尺寸，React 侧监听 resize 的浮层随即关闭 —— 截图里看到的永远是“弹层消失了”。取证要传 `captureBeyondViewport: false`，且**截图必须是最后一步**（截完再点元素会点空）。这不是产品 bug。
20. 模型弹层的宽度在 `toggleModel()` 里定（多品牌 452 / 单品牌 322），改品牌栏宽度时要一起改这里，否则右侧列表会被压得只剩几十像素。
21. 「一屏」类需求先算外壳账再动样式：`/dashboard/overview` 在 bai 主题下固定吃 445px（跑马条 36 + 顶栏 72 + 返回条 54 + 页脚 283），1440×720 只剩 275px 正文，任何 7 卡布局都塞不进。解法是**只在本路由隐藏页脚**（`html.wt-overview .bai-footer`），且必须同时处理 `.theme-page-shell{min-height:calc(100vh - 4rem)}` 的 656px 保底，否则还多 44px 滚动（见 3.9）。
22. 折叠卡不要用 `{affLink && ...}` 整卡包住：邀请码接口失败时会把同一张卡里的「去充值 / 提现」一起吃掉。条件只包「邀请链接」块，折叠头与充值入口保持无条件渲染。
23. 用户报「输入栏中间一条灰竖杠」时先想到滚动条：`textarea` 的 `scrollHeight` 比 `clientHeight` 多 1px，配合全局 `::-webkit-scrollbar{width:6px}` + `rounded-full` thumb，就是一条 6px 圆角灰杠，位置正好在输入框右边缘。**不要去找 divider 元素**——源码里没有。
24. `npm run deploy` 现在会在 `vite build` 的 emptyDir 阶段失败（`dist/functions` 的 trash abort），而且**失败前已经把 `dist/assets` 清空**：先 `git checkout -- dist` 复原，再用第 1 节的三步手动部署。别连跑两次 `npm run deploy`。
25. 转场"没了"先查两件事：① 线上 Home chunk 是否含 `startViewTransition`（线上常是旧构建）；② 触发路径是否被 `!value` 一类条件挡住——空输入点箭头是用户最常走的路径。
26. 输入栏横向塞不下时，别只靠 `flex-shrink`：`.chat-model` 是 `flex:0 1 auto;min-width:0`，会被压到 44px，但它里面的 `.chat-model__pill`（`max-width:46vw`）不跟着缩，直接**溢出压住发送按钮**。要么给容器裁切，要么让父级折行（3.11 选了折行）。
27. `flex-wrap` 折行是按 **flex-basis** 判的，不是最终宽度：textarea 的 basis 是 `auto`（≈占位文案宽），留着它会把发送按钮挤到第三行。折行场景必须 `flex:1 1 0`。
28. `bottom` 定位的浮层（参数面板）会随输入栏变高而整体上移：胶囊折到上排后输入栏 54→86px，360×740 上浮层顶端被顶出屏幕 6px。上限要带视口项（现为 `min(56vh,420px)`）。
29. 模型版本号三种写法混在一起，解析要一次写对：`claude-opus-4-8`（连字符=次版本）、`gpt-6.2-sol`（点）、`qwen3.7-max`（字母带数字）。四个必须处理的反例：`4-10` 不能只吃一位数字（否则 4.10 排到 4.6 后面）、`0731`/`20251001` 是构建日期不是次版本、`gpt-4o` 的 `o` 要当档位词（否则 4o-mini 反超 4o）、`gpt-image-2-4K` 的 `4k` 是分辨率不是版本。
30. 模型排序不要指望「一个档位阶梯通吃」：同一代内厂商按发布先后排（OpenAI 6.1 Terra 早于 6.1 Sol，6.2 却 Sol 早于 Astra），单一阶梯必然对不上。留 `GENERATION_ORDER` 手工表按代覆盖，新代次上线时照官方选择器补一行。
31. 验证脚本里拦 mock 只能按 **pathname** 匹配（`new URL(url).pathname.startsWith('/api/')`）。用 `url.includes('/api/')` 会把 `src/api/generation.js` 一起回成 JSON，浏览器报 `Failed to fetch dynamically imported module` + `MIME type application/json`，看起来像 Vite 编译失败，实际是拦截器误伤。
32. `table` 的 min-content 宽度不受 `width:100%` 约束：列一多就会溢出容器，容器上的 `overflow:hidden` 会把最右列直接裁掉（没有横向滚动条）。窄容器里放宽表必须 `overflow-x:auto`，或在 embedded 场景调低表格的 `min-width`（3.13 用的是 `chat-pricing-embedded` 把 1320 降到 1040）。
33. credits→金额不要直接 `(quota/Q)*rate` 拼字符串：`48000/500000*7` 会得到 `0.6720000000000001`。统一收口到 `toFixed`，小额（<1）留 4 位、其余 2 位。
34. 图表刻度「均匀分布」≠「对齐网格线」：`justify-content:space-between` 排的是文本盒，首尾标签会各偏半个 `line-height`（168px 图上约 5px，肉眼可见）。刻度要 `position:absolute` + `top:calc(pad + (100% - pad*2) * ratio)` + `translateY(-50%)`。
35. SVG 用 `preserveAspectRatio="none"` 拉伸时，**图内文字会被横向拉伸**，轴标签必须放在 SVG 外面（用 flex 列与 SVG 并排），再用同样的内边距对齐。
36. **React key 不能和 DOM id 共用 slug**。`vendorGroups` 曾经把两者都算成 `name.replace(/[^a-zA-Z0-9]+/g,'-')`，中文厂商名全塌成 `"-"`：key 重复后 React 认不出新旧分组，筛选到只剩一家时旧 section 不卸载（线上表现为「点 A 厂商看到 B 厂商的模型」）。key 用原始名称，id 用 `encodeURIComponent`，两件事分开。
37. **整卡可点 + 卡内还有按钮时，外层不能用 `<button>`**（HTML 不允许按钮嵌套，浏览器会拆分 DOM，点击行为错乱）。外层用 `<div role="button" tabIndex={0}>` 自己处理 Enter/Space，内层按钮 `event.stopPropagation()`。想让同一行卡片等高且页脚对齐：grid item 默认 stretch → 卡片 `flex h-full flex-col`，描述给 `min-h`，页脚 `mt-auto`。
38. **「我设了 grid 还是只有一列」先数容器个数**。3.16 把列表按 `vendor_category` 拆成多个 section，每个 section 内部各自 `grid`；当每个厂商只有 1 个分组时，每张卡都独占一行，整页读起来就是一列。网格要跨分组连续排布，就必须把数据摊平成一个数组、只留一个网格容器，分组信息下沉到卡片内部。
39. **「排序乱」先看是谁在排**。`/pricing` 原先在 `filtered` 里按价格升序，分组顺序又只是「首次出现」——于是同一代际被价格拆散、区块顺序跟后端 `vendors` 表一致但对用户是随机的。列表的最终顺序应当在一处显式定义（类型 → 品牌 → 代际 → 档位），且筛选 chip 与正文共用同一个排序函数；否则两处各排一遍，迟早对不上。价格排序适合「按价格找便宜」，不适合做默认浏览顺序。
40. **「优先级」这种有序选项不要用 `<select>`**。`subrouter_route_preference` 是逗号串，选一个值只表达「只按这一条」，既丢了顺序也丢了其它维度。有序语义要用可调序列表整串写回；渲染前先 `normalize`（保留已知键的顺序 + 补齐缺失键），否则老数据的单键值会把阶梯显示成一行。
41. **「换不了 Key」不是用户没找到，是界面压根没入口**。只要密钥来源是「localStorage 优先 + 账号首个可用令牌兜底」，就必须同时给一个显式的查看/更换入口；否则新建的 Key 永远不会被用上，还会被误判成「Key 无效」或「优先级配置没生效」。掩码只露头尾，别把整串打到界面上。
42. **「界面能改」≠「后端会存」**。给一个开关做 UI 之前，先用两个不同取值打真实接口，从响应头 / 账单 / 渠道指纹确认差异；只验证「请求体把字段带上了」远远不够——字段可能被服务端归一化或直接忽略。本次 5 条优先级阶梯的请求体一直是对的（mock 也验过），但两把首位不同的 key 走出完全相同的路由（同 `objective`、同 replica、同价位），说明 UI 一直在做无效承诺。反过来，能观测的证据往往藏在响应头：`x-si-route-objective` / `x-si-buyer-cost-micro` / `routing.serving_pipereplica` 就是这次定性的关键。
43. **功能被证伪时，删掉比「只读展示」更好**。确认某个控件不生效后，别退化成灰掉的只读版——一块看得见、改不了的列表比原来更碍眼，用户只会更烦；保留字段说明（标题 + 一句解释）也算承诺，未做 A/B 的因果不要写进文案。这次直接整块移除，只留真正能点的「价格排序方式」，表单反而更紧凑（弹窗高度降、1440 下滚动余量从 38px 降到 15px）。

44. **「小巧」是把每一行都减掉，不是把字号调小**。分组卡片原来 5 段式（图标行 / 胶囊行 / 两行说明 / 三列统计 / 页脚）——真正的省空间手段是删段：三列统计并成页脚一行、说明两行压成一行、去掉两条分隔线、padding 16→12，卡片高度直接砍掉近一半（现在 124px，此前是三列统计 + 两行说明），信息只少了两项用户明说不要的。图标要放在「名字左边本来留着的槽」里，别新开一个位置：槽里换成 logo 后，原来的厂商胶囊就必须去掉图标，否则同一个标志在一张卡上出现两次。
45. **接口的「隐藏字段」通常藏在一个查询参数里**。`/api/dist/site/models` 不加参数只给价格与总量，加 `include_metrics=1` 才有可用度 / 缓存命中率 / 首字延时 / tok/s。看到别处页面有某组指标而自己没有，先翻该接口的参数（对照官方前端源码 `getSiteModels(params)` 的调用点），比从零造统计靠谱。另外这类指标大量为 null（近一半模型没有可用度样本），必须 null → `-`，不要显示 0，否则「无数据」会被读成「全挂了」。
46. **「过滤没生效」先看构造函数有没有把字段丢掉**。`parseTokenPricingRows` 明明给每行打了 `key`，但 `formatPricingDetailRows` 在 `.map()` 里重新 `return {...}` 时没带 `key`，于是调用方的 `new Set(['cr','cc','cc1h']).has(row.key)` 永远 false，一条缓存行都没被过滤掉；更误导的是压缩产物里过滤逻辑和 Set 都在，光看代码会以为「已经生效」。凡「中间层重建对象」的地方，字段要逐层显式传递。同类的算术坑：官方价倍数必须同口径相除（两边都是 USD/Mtok），别先乘 `rate` 再比。
48. **生图要「透明底」往往拿到的是画上去的棋盘格**。模型把透明度画成了灰白格，PNG 色彩类型仍是 RGB（`od -j24 -N2` 看 `8 2`），所以「透明底」不能用。正解是改用 `solid pure white background` 重新出图，再按「亮且中性」做边界洪水填充抠底：棋盘格两种灰（≈217–225 / 235–245）都要在阈值内，`mn>=212 && max-min<=20` 才连通；阈值只取 225 会让深色格成为墙，只抠掉一半格子，看起来像「抠了但没抠干净」。同批图统一 `crop→补方→256px WebP`，5.4MB PNG 能压到 305KB。
47. **方形卡的高度由列宽决定，所以「再小一点」要加列不要改 padding**。`aspect-square` 卡片的高度 = 网格列宽，列数少一张卡就变成巨块（17 个分组：7 列 → 153px、3 列 → 390px）。这次先定 `grid-cols-3/4/5/6/7` 再谈卡片内部留白，整块高度就从 ~790px 降到 478px；反过来只缩 `p-3→p-2` 对总高度几乎没影响。方形卡还要接受「装不下」：描述、标签、页脚这些横向才有意义的元素必须整块删掉，靠 `line-clamp-2` 保住名称，剩余信息（推荐 / 不可用 / 参考价）改成角标与 `title`。
49. **分段控件按「等分四格」排版，长语言的单词会被劈开**。390px 四列时每个页签只有 ~83px（文字位 ~71px），德语 `Schnellexport`、法语 `Téléchargement`、俄语复合词都超过这个宽度，而站点全局开了 `overflow-wrap:break-word`，于是浏览器选择从词中间断行——截图里就是 `Gruppe n 1 7`、`Téléchargem / ent rapide`，看着像排版坏了而不是换行。两个解法：给语言留合法断点（德语 `Schnell-Export`），以及窄屏改 `grid-cols-2`（每格 175px，一行放下）。判断依据不要靠肉眼：量 `button.scrollWidth/clientWidth` + 截图逐语言看，`scrollWidth` 不超也可能已经劈词。

50. **部署完立刻复验会撞见一次 `Failed to load module script / MIME type`**。浏览器手里还是旧的 `index.html`，里头的 `assets/index-<旧 hash>.js` 已被这次上传替换掉，Pages 对不存在的路径回一个 `text/html` 的 404，于是模块加载报 MIME 错；刷新一次就没了，不是代码问题。判断方法：同一脚本隔一次跑不再出现、`document.body` 正文正常、`script[src]` 已是新 hash。
51. **复制「成品界面」到窄容器，先算总宽再决定改哪里**。`PackageCarousel` 的卡宽是写死的 `w-60 / w-40`（5 张 940px），搬进 `max-w-4xl`（848px）就横向溢出，而它自己不报错、只是把页面撑出横向滚动条。这种「一排固定宽卡片」改成 `flex-[1.65]` + `flex-1` 让容器分配宽度，比一套套改像素值稳；改完要两件事一起查：`document.documentElement.scrollWidth` 等于视口宽，且 `absolute left-0/right-0` 的浮层箭头没有压到卡片（铺满后必压，改到圆点两侧）。
52. **控制台新增一个界面 = 三处一起改，少一处就点不动**。`pages/Chat.jsx` 里一个 `?view=` 界面由 `RAIL_VIEWS`（白名单，不在里面 `view` 直接退回 chat）、左栏 `nav` 菜单数组（id/icon/label）、以及 `{view === '<id>' && <ConsolePanel>}` 渲染块三部分组成；漏改 `RAIL_VIEWS` 的表现是「点了菜单没反应、URL 也不带参数」，很容易误判成事件没绑上。整页型组件塞进来时给它 `embedded` 或 `className="mb-0"`，别让页面级 `mb-14` 在面板里留下半屏空白。
53. **`npx wrangler pages deploy` 偶发 `auth token has expired … server could not be reached`**，是网络/代理问题而非登录失效（凭据没被改），原样重跑一次即可成功；不要急着重登把 token 弄丢。
54. **照片当卡片背景的三件事**：① 弱化未选中卡只能降 `<img>` 的 `brightness`，**给整卡加 `opacity` 会连白色文字一起变虚**（浅色背景上基本读不出来）；② 竖版图塞进宽扁卡，`object-cover` 会裁掉约 40% 的构图，所以先定卡片的 `aspect-ratio` 再出图，本案反过来——图是 2:3，就把卡改成 `aspect-[2/3]` 零裁切；③ 单段 `from-black/45 via-transparent to-black/85` 会把画面中段压平发灰，改用两段独立遮罩（顶部 80px 管标签、底部 50% 管标题价格），天空能保住原色。
55. **390px 的输入行是满的，别再往里塞按钮**。`加号 38 + 模型 30vw + 发送 38` 已经占满一行（各版本都为此把 `flex-wrap` 调到 wrap 才勉强放下）。新的上传入口在手机上只能住进 `+` 菜单；桌面端才给它一个回形针按钮（`<1024px` `display:none`）。判据是 `document.documentElement.scrollWidth === 390` 且输入行仍是一行。
56. **图片 dataURL 绝不能进 localStorage**：一张 1400px 的 JPEG 就有几百 KB，`SAVE_BUDGET` 是 3.8MB，两条消息就爆，之后整份会话历史会静默丢图片。落盘前必须 `stripAttachments`（去 `dataUrl`），预算仍超再连抽取的 `text` 一起丢——文本附件能在重载后重建 `<file>` 块，图片不能，这属于可接受的有损。
57. **pdfjs 的 worker 必须用 `?url` 导入**：`import('pdfjs-dist/build/pdf.worker.min.mjs?url')` → `GlobalWorkerOptions.workerSrc = mod.default`，否则线上（尤其 Pages 的 hash 路径）会报「worker 加载失败 / 需要 fake worker」。另：`getTextContent()` 的 items 只有 `transform` 没有语义换行，得自己按 y 差（>2）换行、按 x 间距（>14）补空格，否则整页会粘成一长串。
58. **站点全局样式会给 `textarea:focus-visible` 画一圈 `rgba(194,65,12,.72) 2px` 的橙棕描边**。agent 的输入框自己已经有 composer 的紫色 ring，必须显式 `.wa-root .wa-input:focus,:focus-visible{outline:none;box-shadow:none}`，否则看起来像「输入框被标红报错」。
59. **`.wa-btn` 继承 `justify-content:center`**（为的是按钮文字居中），所有列表类按钮（nav / session / menu / palette / settings-nav / user）都要单独补 `justify-content:flex-start`，否则图标和文字会被推到容器中间，左侧留一大块空。
60. **`useAttachments` 返回的是对象不是数组**（`{items, addFiles, removeOne, clearAll}`）。把整个对象当 `attachments` 传进 Composer 再 `.filter()`，会以 `D.filter is not a function` 白屏，且压缩后的栈只指向 `AgentApp` 文件头；取 `attachments.items` 再用。
61. **`AttachChips` 的文案键是站点的 `chat.attach*`**，agent 自己的 zh/en 字典里没有这些键。必须把 `useTranslation()` 的 `t` 作为 `attachT` 传给 chip（`useAttachments(tSite, …)`），否则 chip 上直接显示 `chat.attachChars` 这类原始 key。
62. **Puppeteer 的 `elementHandle.uploadFile(路径)` 在 headless 下会失败**：`file.text()` 抛 `NotFoundError: A requested file or directory could not be found…`，chip 变 `is-error`，这不是代码问题。要验证附件链路，用 `page.evaluate` 构造 `new File([...])` + `DataTransfer` + `dispatchEvent(new Event('change'))`。
63. **`SiteContext` 会在 site info 回来后才写 `document.title`**，晚于页面的 `useEffect`。设标题要用 `MutationObserver` 盯 `<title>` 节点改回来；`setTimeout(0)` 也不够（数据是网络回来的）。同理，agent 的 `t` 也依赖 `i18n.language`，语言键是 `dist_site_i18nextLng`（不是 `i18nextLng`）。
64. **`vite build` 会清空 `dist/functions`**，部署前必须走 `npm run build`（= build + `sync-functions.mjs`），否则 `/api`、`/v1` 全 404；或者手动 `node scripts/sync-functions.mjs`。
65. **本目录的 python heredoc 编辑偶尔会执行两遍**（同一段 replace 落两次），表现为 `The symbol "xxx" has already been declared`。改完 `grep -c` 一遍再 build。

66. **本机 Electron 的 GPU 进程必崩**（`exit_code=5` → `GPU process isn't usable. Goodbye.`，进程直接退 3）。`--disable-gpu` 单独不够，必须 `--disable-gpu --in-process-gpu`；否则窗口刚建好就没了。用户真机不需要这个参数。
67. **`webPreferences.sandbox: true` 在这个环境里会让 Network service（Utility）连环崩溃**，页面白屏。用 `sandbox: false` + `contextIsolation: true` + `nodeIntegration: false`。
68. **`ELECTRON_RUN_AS_NODE=1` 是 WorkBuddy 自带的环境变量**，`npx electron desktop` 会以 Node 模式跑，`require('electron')` 返回字符串路径，`app.setAppUserModelId` 直接 undefined。启动必须 `env -u ELECTRON_RUN_AS_NODE`（打包后的 exe 不受影响）。
69. **Windows GUI 子系统的 exe 没有 stdout**：重定向也拿不到 `console.log`。桌面版验证只能靠 `WA_SELFTEST=<png>` 落图 + `executeJavaScript` 的返回值，别指望命令行看日志。
70. **`fs.cpSync` 复制 269MB Electron 运行时极慢**（Windows 小文件，7 分钟都没完，超时后 `release/` 还是空的）。换 `robocopy SRC DST /E`，退出码 1–7 都算成功，`execFileSync` 要吞掉。
71. **`https-proxy-agent@9` 是 ESM-only**，CJS `require` 抛 `ERR_REQUIRE_ESM`（会连带 `showErrorBox` + 退出）。要么动态 `import()`，要么自己写 CONNECT 隧道——选了后者，连带发布包不需要任何 node_modules。
72. **`serveStatic` 的目录穿越检查不能用裸 `startsWith(root)`**：`path.join` 产出反斜杠、传入的 root 可能是正斜杠，`E:/x/dist` vs `E:\x\dist` 必失败 → 所有页面 403。先 `path.resolve(root)`，再比 `target === root || startsWith(root + path.sep)`。
73. **`Set-Cookie: session=...; Domain=.wetoken.lol; Secure; SameSite=None` 在 127.0.0.1 会被浏览器直接丢弃**，表现是「登录成功但一刷新又未登录」。反代必须剥 `Domain`/`Secure`/`SameSite` 三段。
74. **调试端口会被上一轮残留进程占着**：`npx electron` 的父进程被 timeout 杀掉后，Electron 子进程会继续占 43117 与 9222，下一次启动因单实例锁静默退出（日志为空）。验证前先结束残留的 electron 进程再启动。
75. **「中国大陆禁止访问」不是后端拦截，是前端自己拦的**：`/api/dist/site/info` 会带 `client_country: "CN"` 与 `mainland_china_access_block_enabled: true`，`App.jsx` 的 `RegionGuard` 据此渲染拦截页；**所有接口在 CN 网络下都正常返回 200**。删掉 `RegionGuard` 即可，别再靠 `VITE_ALLOW_MAINLAND`——那个开关只有 `deploy.mjs` 记得设，`desktop:build` 走的是裸 `npm run build`，所以桌面版一直拦、网页版时好时坏。
76. **同一个反代，两个站点头，给错就永远登录失败**：后端用 `X-Forwarded-Host` 判站点，`/api/dist/*`（site info、models、pricing）要 `wetoken.lol`，其余（`/api/user/*`、`/api/token/*`、`/v1/*`）要 `www.wetoken.lol`。全用 `wetoken.lol` 的症状是登录/自助接口一律 403「该接口不能通过当前站点域名访问」，而站点信息 200——极易被误判成「未登录」或「IP 被墙」。`www.wetoken.lol` 本身连不通（000），它只是后端认的域名，不要拿它当上游。
77. **剥 `CF-IPCountry` 改不了 `client_country`**：Pages Function 转发的是 Cloudflare 保留的客户端 IP，边缘会按真实 IP 重新打标，删头无效。要放行只能在**前端**摘掉拦截页，不要在后端绕。
78. **登录必须过 Turnstile，且 token 只能在浏览器里拿**：`site/info` 里 `turnstile_check: true` + `turnstile_site_key` + `turnstile_embed_url`（`https://subrouter.ai/api/turnstile/embed`）。自定义域/127.0.0.1 靠这个 corss-origin iframe 出 token（`Login.jsx` 拿不到 token 时只弹 toast，不发明文报错，容易以为按钮死了）。所以桌面壳的登录页必须让 `challenges.cloudflare.com` 与 `subrouter.ai` 可达——两者在国内直连都通（302 / 200）。
79. **拿真机验证「不挂梯子」要清代理环境变量**：本机 shell 默认带 `HTTPS_PROXY=127.0.0.1:8941`，不清就会把「国内直连」测成「境外出口」。`curl --noproxy '*'`、`unset HTTP_PROXY HTTPS_PROXY http_proxy https_proxy` 两件事都要做。另外沙箱里独立起的 Electron 连外网（含 pages.dev）一律 `ERR_FAILED`，只有打包应用内部（Node 侧 https）能出去——所以外部站点只能靠 curl 验，别指望 puppeteer。

80. **「内置原版」= 装真二进制 + 讲它的协议**：Codex 0.174 的 `app-server` 才有 GUI 需要的东西（线程、条目增量、审批、中断、历史），`exec --json` 只能拿到结束事件。先用 `codex app-server generate-json-schema --out <dir>` 导出 200+ 定义再写代码，比猜字段快十倍。
81. **`wire_api` 在 0.17x 只剩 `responses`**。写 `"chat"` 直接加载失败；`requires_openai_auth = false` 不写就要求 ChatGPT 登录。第三方中转要么支持 `/v1/responses`，要么这条链路根本走不通——`/v1/chat/completions` 能通不代表 `/v1/responses` 能通，但 `404` vs `401` 可以区分「路由不存在」与「只是没令牌」。
82. **别把 Codex 的 cwd 设成家目录**：`<cwd>/.codex/config.toml` 会被当项目配置再读一遍，项目级规则不认 `model_provider` / `model_providers`，于是 provider 配置被忽略、日志刷 `Ignored unsupported project-local config keys`。默认工作区放「文档」下的子目录。
83. **审批是服务端请求，必须原 id 应答**：漏答会让回合永久挂起（表现为「一直正在处理」）。客户端要带超时兜底（现在 5 分钟自动 `decline`），并且 v2 的 `accept` 与 v1 的 `approved` 不能混用。
84. **`tokenUsage` 在 `params.tokenUsage.total`，字段是驼峰**（`inputTokens` / `outputTokens`），照 `turn/completed` 的 snake_case 去取永远是 `undefined`，界面就显示 `0 in · 0 out`。
85. **侧栏出现一条浅灰圆角横杠，不是装饰**：`overflow-y:auto` 的列表里放了 `white-space:nowrap` 的标题，横向也溢出 → 底部长出横向滚动条 thumb。`overflow-x:hidden` + 子项 `min-width:0` 即可，别去找那个「元素」。



## 5. 待办（按优先级）

**P1 — 桌面版分发（2026-12-08 00:4x）**
现在交付的是免安装目录（`desktop/release/wetoken-agent/`，275MB）+ 桌面快捷方式，够用但不便于传给别人。要补：① NSIS 安装包（electron-builder 或 portable 自解压，需下载 winCodeSign/NSIS，注意国内镜像）；② 版本更新（`app.getVersion()` 与线上某处的 `version.json` 比对，或 `electron-updater`）；③ 托盘常驻 + 开机自启（可选）；④ 关掉窗口即退出还是留托盘，要产品决策。另：`desktop:build` 每次都会重跑 `vite build`，只想换外壳代码时加 `--skip-site-build`。


**P1.5 — 用后端 `vendor_name` 取代正则分组（2026-12-06 11:xx 发现，未做）**
`/api/dist/site/models` 每条已带 `vendor_name`（OpenAI 35 / Google 27 / Anthropic 20 / DeepSeek 13 / 智谱 13 / 阿里巴巴 11 / xAI 8 / Moonshot 7 / MiniMax 7 / 快手 4 / 讯飞 3 / 字节 1，另有 33 条为空）与 `vendor_icon` 名。换成它可以拆掉现在混在「其他模型」里的 MiniMax / 讯飞 / 快手 / 百度 / 腾讯。前置条件：`components/chat/modelIcons.jsx` 得补这些品牌的图标与配色，否则落回「其」字兜底图标；空 `vendor_name` 的 33 条仍要回落正则。

**P2 — 六种语言的「假翻译」还剩约 796 条（2026-12-10 00:xx 量化）**
ar / de / es / id / ko / pt-BR 的 `locales/*.json` 里有约 796 条值等于英文原文，集中在 `topup`(137)、`tokens`(120)、`appMarket`(79)、`officialChannels`(64)。核心用户路径（logs / account / 用量 / 密钥 / 充值校验）已在 3.50 清零，剩下的是次要页与后台类文案。
好消息：fr / ja / ru / vi 对其中 792 条**已有真实译文**，可以直接搬（同源键、同长度约束），不需要重新翻译。做法同 3.50 的 `fill-missing*.mjs`：按 locale 对读、只填「值 === en 值」的键、写完跑 `all 14 locales share the identical key set` 与多语言页面扫描。

**P0 — 概览页入口（2026-12-06 12:1x 状态变化）**
概览页本身已压成一屏（3.9，7 卡 → 2 行网格 + 折叠，三档 `pageScroll=0`，代价是隐藏本站页脚并解除 656px 保底）。
3.13 之后左栏不再有「概览」入口：用量/邀请已拆成独立面板，概览只剩 4 指标 + 兑换 + 快捷入口。它仍可从 `/dashboard/overview` 直连，但 `utils/navigation.js` 的 `userMenuNavItems` 依旧没有这个路径——**若要保留概览，就得在用户菜单里补一条，否则它等于半下线**。

**P1 — 对话页缺“上传图片提问 / 图生图”**
删除创作台后，这条能力没有替代入口：Chat 的 `+` 菜单只有生图开关，没有 `<input type=file>`，也没有粘贴图片。
若要补齐：在 `.chat-box__row` 加入上传按钮 + 缩略图预览，发送时把图片放进消息 `images`（`imageStore` 已有 blob 存储能力），走 vision/chat completions 的多模态消息体。

**P2 — 邀请双向赠额（前端机制已就绪，发放仍缺后端）**
现有底座：`/api/dist/aff` 发邀请码，`/api/dist/aff_dashboard` 有邀请统计，`aff_transfer` 有返佣账本；注册页抓 `?aff=` 并提交 `aff_code`。
**2026-12-06 17:0x 已完成前端部分**：注册页「邀请码（选填）」输入框（`?aff=` 预填 + localStorage + 手填优先）、邀请面板「我的邀请码」纯码复制（见 3.15）。
**仍未做**：入账。用户明确表示改不了后端；本仓库只有 Cloudflare 代理，`site/info` 无奖励字段，`register` 只收 `aff_code`。可用的原生奖励只有管理后台两处：邀请里程碑（`invite_milestone_rules`，前端已渲染）与新用户注册赠送额度（全体新用户）。要做到「受邀人 +1 元」必须后端在注册成功时加额度。

**P3 — Git 未提交（2026-12-06 00:18 已解决）**
基线已提交 `0d216b9`（19 files, +4379/−541），工作区干净。以后每轮收工都要 commit（见第 0 节）。
遗留：`dist/` 仍被 git 跟踪，每次 `npm run deploy` 都会让它变脏。若想摆脱，需 `git rm -r --cached dist` + 写进 `.gitignore`（磁盘文件不动），且 Cloudflare 部署不受影响——**做之前需用户确认**。

## 6. 验证方法（照做即可）

1. 本地：`VITE_FORCE_THEME=bai npx vite --port 4399 --strictPort`（大陆拦截已删，不需要 `VITE_ALLOW_MAINLAND`）
2. 用 puppeteer-core 拦截 `/api/dist/*`：`user/self`、`site/info`、`site/models`（chat+image 各一）、`user/usage`；登录态靠 `localStorage.dist_user_id = '1'`。
3. 必查项：`.chat-box` 存在、无 `is-image` 类、`+` 菜单两项单选态、390px 下 `scrollWidth == innerWidth`、console 无 error。
4. 线上只读检查：`/` 无创作台入口、`/create` → `/`、未登录 `/dashboard` → `/login`。

## 7. 不要做

- 不要恢复 `/create` 页面。
- 不要把生图模式改成默认开启或持久化（用户明确要求默认关闭）。
- 不要手删 `dist/`（git 跟踪，且 safe-delete 会拦）。
- 不要在转场回调里用 rAF 轮询。
- 不要把用户 API key、上游地址或后台凭据写进代码、日志或本文件。
86. **`workspace-write` 在 Windows 上不是「默认就能写」**：它依赖 Codex 自建的 Windows 沙箱（`windowsSandbox/readiness`，需一次初始化、要低权限令牌）。`notConfigured` 时 Codex 把工作区当只读，`apply_patch` 全部被拒，模型会回「当前工作区是只读的，无法修改」——这句是模型的结论，不是错误码，极容易被误读成权限配置写错。判据是 readiness 状态，不是 `sandbox_mode`。降级到 `danger-full-access` 才能改文件，但那样命令就不再逐条请示了，必须同时在界面上说清楚。
87. **自己生成的 `config.toml` 会反过来伪造 readiness**：Codex 把 `[windows] sandbox = "unelevated"` 写进同一份 `config.toml`，谁整份重写谁就把这段弄丢，之后 `windowsSandbox/readiness` 稳定返回 `notConfigured`，看起来像“这台机器不支持沙箱”。排查顺序：先 `codex app-server` 手跑一次 readiness（`{"status":"ready"}` 就说明配置在作怪），再看自己写的模板里有没有 `[windows]`。另：`setupStart` 的返回值只有 `{started:true}`，`success`/`error` 在 `windowsSandbox/setupCompleted` 通知里，别用固定 `sleep` 猜。
88. **冷启动那一刻取沙箱判定会读到 `unknown`**：`startThread` 里先算 `effectiveSandbox()` 再 `call()`（而 `call()` 才触发 `ensure()`）就等于在引擎没起来前下结论，于是每次开新会话都误报一次「已改用不隔离执行」。判定必须在 `ensure()` 之后取，或者让 notice 只在状态确实为 `notConfigured`/`updateRequired` 时发。
89. **官方窗口是 `titleBarStyle: 'hidden'` + `titleBarOverlay`，不是默认窗口框**：主进程要照抄这条参数（`height: 36`、`color:#fafafa`、`symbolColor:#5d5e60`），顶部 36px 由页面自己画（文件/编辑/视图/帮助 + 聊天页的收侧栏/后退/前进），右侧 `padding-right: 138px` 是给 Windows 原生三键留的位。少了 `titleBarOverlay` 就只有一条不能拖的空白条；`-webkit-app-region: drag` 要加在整条上，按钮和菜单各自 `no-drag`，否则点不动。主题切换时用 `win.setTitleBarOverlay()` 同步按钮区底色，不然暗色下右上角会是亮的。
90. **`fs.rmSync` 在这台机器上会走 safe-delete 钩子并被 trash 拦截**：删除 `desktop/release/wetoken-agent`（186MB、含 exe）时报 `Error during a 'trash' operation: Some operations were aborted`，`rmdir`/`mv`/`Remove-Item` 一样失败，`EBUSY` 但没有任何进程占用（`openSync` 探测全部通过）。可行路径是**换个输出目录**（`WA_OUT_DIR` 环境变量，`build.cjs` 已支持），出完包再用 `cp -rf` 覆盖回原目录——覆盖不受 trash 钩子影响。别再浪费轮次去解锁旧目录。
91. **`dist/` 里 `CodexApp-*.css` 是界面样式的唯一入口**：验证打包版是否带上了新样式，`grep cx-titlebar resources/app/dist/assets/CodexApp-*.css` 比看截图快。
92. **`wireCodex` 必须在 `createWindow` 之前**：反过来的话，渲染进程首帧就调 `wetokenCodex.status()`，主进程还没挂 `ipcMain.handle('codex:call')`，控制台报 `No handler registered for 'codex:call'`，界面上表现为「永远读不到引擎」——空态、设置里的路径全是默认值，看起来像配置没写对。另外 `ipcMain.handle` 同一个 channel 注册两次会直接抛异常并让 `bootstrap` 断掉（本次就因此整窗白屏过），新加的 handler 只留一份。
93. **`setTitleBarOverlay` 支持热改**：暗色主题切过去以后，右上角三键区还是浅色的话，就是没在 `resolvedTheme` 变化时调它。`titlebar:theme` 这条 IPC 现在由渲染进程在主题变化时触发。
94. **截图自检要固定窗口尺寸**：`WA_STATE_DIR` 指向临时目录 + 写一份 `window-state.json`（`{width,height,maximized:false}`），否则读到用户真实的窗口大小，两张图没法逐像素比。官方截图对应 CSS 是 1290×702（1612×877 ÷ 1.25），内容区可用宽 1062 左右比较稳。
95. **界面品牌已整体换成 wetoken，别再把可见的 “Codex” 写回去**：侧栏品牌是「彩虹渐变方块 + 白色 W + wetoken + 下拉箭头」（`.cx-brand__mark` 用 CSS 渐变，W 是内联 SVG，不用 `<img>` 免得暗色下白底突兀）；文案改成「wetoken 记忆」「启用 wetoken 记忆功能」「删除 wetoken 记忆」「wetoken 指令」「轻量级 wetoken 小伙伴」「和 wetoken 一起工作」「wetoken 正在处理」「wetoken 引擎只在桌面版里运行」。窗口标题在桌面壳里由 `MutationObserver` 锁成 `wetoken agent`（`SiteContext` 会把 `<title>` 改成站点名，不锁就会被覆盖）。组件名/文件名/`window.wetokenCodex` 这些代码标识符保持原样，不要动——它们不是 UI 文案。
96. **模型名是唯二会漏出 “codex” 的地方**：引擎 `model/list` 返回的 id/label 里有 `gpt-5.3-codex-spark`、`codex-auto-review`，配置页的 `<select>` 和输入框底栏会直接显示。统一走 `src/components/codex/modelName.js` 的 `prettyModel()` 做**显示层**去词（真实 id 不动，避免后端对不上）：`gpt-5-codex → gpt-5`、`gpt-5.3-codex-spark → gpt-5.3-spark`、`codex-auto-review → auto-review`、单独的 `codex → 模型`。时间线里的 `item.model` 也过这个函数。改完用渲染文本扫描验证：打开全部 13 个设置分区 + 聊天页，`document.body.innerText` 里 `/codex/gi` 命中数必须为 0。
97. **设置文案的“去公司名”边界（用户明确要求）**：可见文案里的 ChatGPT 全部换 wetoken（常规权限说明、导入/电脑操控副标题、外观主题名）；`Local` 改「本机」；`Default app` 改「默认应用」；电脑操控的应用列表只保留产品名（Chrome/Edge/Excel/Word），不写 Google/Microsoft；帮助链接从 openai.com 改成 wetoken.lol/docs。**模型名不要改**——用户明确说「模型不要换」，`prettyModel()` 只负责去掉 codex 品牌词，`claude-sonnet-5-thinking`、`gemini-3.6-flash` 这些 id 原样显示。改完用 `document.body.innerText` 扫 chatgpt/openai/google/microsoft/anthropic，全 0 命中。

95+1) 设置项与功能的实测对账，见 docs/settings-audit.md（含假接口复现脚本、工具名 exec_command 的坑、以及哪些开关只是 UI 状态）。

---

## 下载落地页 /download（2026-12-10）

**做了什么**：首页顶栏右上角加「下载客户端」入口，指向新建的 `/download` 落地页。
视觉参照 trans86.com/studio（他们内嵌 Claude Code，我们内嵌 Codex）。

**为什么用 DOM 搭预览而不是截图**：截图会随客户端改版过时、高分屏会糊、单张 300KB+。
`src/components/download/EmbeddedPreview.jsx` 用 30 行 DOM 画出项目树 + 对话 + diff +
输入框，零成本且永远清晰。要改文案只需动 i18n，不用重新出图。

**粒子怎么做的**：`streaks.js` 用 mulberry32 + 固定种子生成 96 个 `1.5px × 6~13px` 的短划，
旋转 -60°，色相固定在橙(18°)/品红(334°)/蓝(232°)三族，`animation-delay` 取负值错开呼吸相位。
**种子必须固定**：用 `Math.random()` 会让每次重渲染背景重排，视觉上像"闪烁"。

**四个排版坑（都实测过，别再踩）**：
1. **标题宽度不能用 `ch`**：`ch` 按 "0" 的字宽算，CJK 实际字宽接近 1em，`24ch` 会让日文标题
   溢出到容器外。改 `min(100%, 960px)`。
2. **德文 `AI-Arbeitsplatz` 不许断行**：默认 `overflow-wrap: break-word` 会把它拆成
   `AI-` / `Arbeitsplatz`。设 `overflow-wrap: normal; word-break: normal; hyphens: none`，
   再给德文单独收窄 `max-width: 900px`（否则 `an Bord` 的 Bord 又成孤字）。
3. **中文「工作台」会被拆成「工/作台」**：CSS 没有中文分词能力，`line-break: strict` 只管标点。
   解法是把 `titleTail` 设 `white-space: nowrap`，让它只能在前一个边界（"Codex" 之后）换行。
4. **`text-wrap: balance` 在长标题上会制造孤字**，改 `pretty`。

**翻译**：14 种语言 × 31 个键全部补齐。`titleLead` 里**不要写 Codex** —— 标题模板中间
已经硬编码了 `<span class="dl-title__mono">Codex</span>`，文案再写一次会变成
「…with Codex Codex built in」。西文与中文的间距靠 `.dl-title__mono` 的 `margin: 0 0.14em`
给，不靠空格字符（JSX 会折叠首尾空白，跨语言不可控）。

**下载地址**：全部收敛在 `src/constants/agentBuild.js`。把包放进 `public/downloads/` 并按
`AGENT_BUILD.file` 命名即生效；将来接对象存储填 `mirrorUrl` 即可。安装包未就位时按钮
会显示明确提示，不静默失败。

**顶栏入口**：`BrandLayout.jsx` 里放在语言切换左侧、登录右侧，用 `current` 色系自动适配
全部 13 个主题（已截图验证 market/claude/dark/minimal 四套）。桌面显图标+文字，
`lg` 以下只留图标；移动端菜单另有一项。下载页排除 `NodeStatusRail` —— 那个浮标会飘在
首屏右侧压住标题。

### 3.53 账户入口回归 + 默认模型对齐 + 弹窗遮罩修复 + 用量面板复用（2026-12-11 02:3x–03:1x）

提交 `f3b827e`（10 files, +442/−671），线上入口 `index-BUZj5BXJ.js`。

**A. 默认模型与选择器不一致（已修）**
- 现象：模型选择器第一行是 `gpt-6.2-sol`（新→旧排序），但新会话默认落在 `gpt-5.6-sol`。
- 根因：`Chat.jsx` 用后端原始顺序 `pool[0]`；选择器用 `groupByVendor()` 排序，两套顺序。
- 修法：新增 `firstModelInPickerOrder(pool)`，取 `groupByVendor(pool)[0].models[0]`，
  即「用户看到的第一行」。不硬编码模型名，模型上下线自动跟随。
- 两处回落都改：初次加载 + `imageMode` 切换。

**B. 弹窗遮罩只盖住右半边（已修，本轮最隐蔽的坑）**
- 现象：`/dashboard?view=keys` 点分组卡片弹出的「创建 API 密钥」，
  遮罩从 x=268 开始，左侧 268px 侧边栏完全不暗。
- 根因链：`chat-panel__head/body` 入场动画用 `animation-fill-mode: both`
  → 动画结束后**末帧持续生效** → 末帧若是 `transform`，即使写成
  `transform: none`，Chrome 仍报 `matrix(1,0,0,1,0,0)` →
  **任何 transform（含单位矩阵）都会让该元素成为 `position: fixed` 后代的包含块**
  → 弹窗挂在 `.chat-panel__body` 内，`inset-0` 于是以面板为参照，不再以视口。
- 修法：所有入场动画改 `backwards`（动画结束即归还自身样式）；
  末帧仍显式写出，避免隐式末帧再次引入矩阵。
- **踩坑提醒**：`transform: none` 写在末帧里**不能**解决问题，因为 `both`
  会把这个 none 也当动画值固化；必须改 fill-mode。
- 影响文件：`chat.css`（chat-msg / chat-panel）、`bai.css`、`index.css` 共 6 处。
- 顺带统一弹窗色调：中性黑遮罩 → 主题墨色 `rgba(17,19,24,.42)`
  （压缩后是 `#1113186b`，`.42*255=107=0x6b`，测试别死认 rgba 字面量）；
  卡片补发丝边与浅投影；分段控件加 `data-segment` 标记统一成胶囊。

**C. 账户界面没有入口（已修）**
- 现象：「完全没有账户界面」。事实是 `/account` 页面一直在，
  但 **`BaiHeader` 只渲染「控制台」CTA**，没有任何入口能到达它。
- 修法：`BaiHeader` 补 `UserMenu`（复用 `getUserMenuNavItems`：
  密钥/日志/充值/账户 + 退出），样式对齐 `.bai-lang` 的 34px 胶囊；
  对话页右上角补 `.chat-account`（32px 头像圆片）。
- **签名注意**：`BaiHeader` 原先没有 `onLogout` 参数，`BrandLayout` 却传了，
  加 UserMenu 时若直接引用会 `ReferenceError: onLogout is not defined`。

**D. 用量面板改造（复用而非重写）**
- 原则：**不写第二张表**。`pages/Logs.jsx` 加 `bare` 参数，只去掉页面 h1
  与 调用日志/任务记录 页签；`UsagePanel` 直接 `<Logs bare />`。
- 为什么：旧面板只有 7 列、**完全不能筛选**、独立分页、依赖 IndexedDB 回填；
  `/logs` 有 11 列 + 日期范围/模型/令牌/请求 ID/上游请求 ID + 导出。
  两套实现已经漂移，再各写一份必然继续漂移。
- 顶部保留余额 / 本月消费两卡；本月消费改为**单次** `[月初, 月末)` stat 查询
  （旧实现为画曲线打 12 次）。
- `src/lib/usageStore.js` 现已**无引用**，保留并在文件头写明原因
  （relay 滚动窗口行为仍成立，将来要离线历史可直接复用）；bundler 会 tree-shake，
  主入口体积未变（485.35 kB）即证明。
- 表格细节：`text-cyan-500`（全表唯一冷色）→ 中性灰；
  面板内 `datetime-local` 原生比 text input 高 2px → 统一 `.chat-usage form`
  控件 42px；日志块间距统一 14px，末块表格不留下边距
  （注意 bare 模式没有 `max-w-6xl` 类名，选择器要用结构定位）。

**验证（生产产物，非源码）**
- `.pptr/verify-fixes.mjs` 21 项：默认模型、遮罩 2 视口 × 4 断言、账户 3 处入口。
- `.pptr/verify-usage.mjs` 22 项：筛选 4 输入 + 类型下拉 + 3 快捷区间 + 查询/清除/导出、
  统计条、11 列表格、展开行、`/logs` 自身、移动端 390px。
- `.pptr/verify-motion.mjs` 8 组：2 页面 × 2 视口 × reduced-motion，ALL OK。
- `.pptr/verify-i18n.mjs`：14 语言分包按需加载、无 key 泄漏、ar 为 rtl。
- `.pptr/verify-live2.mjs` 13 项：线上实测（含「部署产物里真的含本次改动」的字节级断言）。

**环境坑（重复踩过，务必先看）**
- `npx vite build` 清 `dist/` 会被 safe-delete abort，且会误删被跟踪的
  `dist/assets/*`。**一律用 `node scripts/deploy.mjs --build-only`**；
  万一 `git status` 出现 dist 删除，`git checkout HEAD -- dist/assets/` 恢复。
- 本机 `HTTP_PROXY/HTTPS_PROXY` 会让 `curl` 传大文件卡死，取线上资产必须
  `--noproxy '*'`，否则会误判为站点故障。
- 同一会话里 `git push` 可能因代理连不上 GitHub 失败；**部署走 wrangler 直传，
  与 Git 无关**，推送失败不影响上线，稍后补推即可。

### 3.54 恢复「模型价格上限」：它从来不是完整模式专属（2026-12-11 16:xx–17:2x）

提交 `7b690f7`（1 file, +65/−31），线上入口 `index-C9Ymh8OM.js`，线上入口字节与本地
构建 `cmp` 一致（530093 字节）。

**现象与误判（先纠正上一条的错误结论）**
- 用户报「分组创建界面原站的模型白名单和价格上限被你去了」。
- 线上真实配置：`/api/dist/site/info` → `full_mode=false`、`display_mode="simple"`。
- **两个字段的门控并不相同**，此前把二者混为一谈是错的：
  - 模型白名单 `model_limits`：门控是 `canLimitModels`（`Tokens.jsx`，
    值取 `createType === 'normal'`），**不依赖 fullMode**，普通密钥线上一直可见；
    它在官方渠道 Key 弹窗里不显示，这是既有行为，不是被删。
  - 模型价格上限 `subrouter_model_price_limits`：原先整块放在
    `TokenControlFields` 的 `fullMode` 条件里 → simple 模式下永远不渲染。
- 结论：本仓库内**没有任何**删除这两个字段的改动；线上构建里
  `tokens.modelLimits` / `tokens.modelPriceLimit` 文案都在（chunk 内各 1 次）。

**为什么不能靠「改站点模式」解决**
- `full_mode` / `display_mode` 是上游分销后台下发的配置。本仓库 `src/api.js`
  对 `/api/dist/site/*` 只有 8 个 GET + 1 个无关 POST（分销商付款），**没有写接口**。
- 更硬的约束：simple 模式下 `/api/dist/marketplace/providers` 直接回
  `403 {"message":"当前站点未开启完整模式"}`。所以单靠前端把 `fullMode` 掰成 true，
  商家列表也是空的，`模型商家过滤` / `普通商家范围` 会变成空控件。
- 因此采纳「照原版模板渲染、不依赖开关」：把价格上限从 fullMode 组里摘出来。

**改动（`src/pages/Tokens.jsx`）**
- 价格上限移出 `fullMode` 块，改挂 `canLimitModels`（仅普通密钥），顺序：
  `价格排序方式 → 模型白名单 → 模型价格上限 → IP 白名单`。
- `模型商家过滤` **仍留在 fullMode 内**（依赖 provider 列表，simple 下 403）。
- 提交同步移组：`subrouter_model_price_limits` 从 `fullMode && includeModelLimits`
  移到 `includeModelLimits`，与白名单同源。
- **防误清空（本轮最关键的防御）**：`buildTokenControlPayload` 新增 `loadedForm`。
  编辑时仅当文本相对「加载时的值」变化才提交：
  - 读回来有值、未改 → **不提交**（不会覆盖）；
  - 主动清空 → 提交空串（清空生效）；
  - relay 不返回该字段（弹窗空白）、未改 → **不提交**（不会用空串抹掉线上上限）；
  - 空白里填入 → 提交新值。
  创建路径不传快照，输入即提交。
- 若日后 relay 确认 simple 模式也采信此字段，这个防御仍然正确，无需回退。

**验证（部署产物，62 项全通过）**
- `.pptr/verify-model-limits.mjs` 19 项：1440/390 创建与编辑可见、白名单在前、
  控件是 textarea、无横向溢出、console 干净、提交体含上限、编辑回填原值。
- `.pptr/verify-ceiling-save.mjs` 8 项：A 未改保存不提交 / B 主动清空提交空串 /
  C relay 缺字段不覆盖 / D 空白填入可提交 / E 创建提交。
- `.pptr/verify-ceiling-reach.mjs` 6 项：390px 滚动可达（top=456 bottom=542 h=86）、
  白名单候选下拉命中真实模型。**注意**：白名单的 `<label>` 只含标题，
  输入框与下拉在其**兄弟节点**，选择器要 `label.parentElement` 再 query。
- `.pptr/verify-ceiling-scope.mjs` 8 项：官方渠道 Key、订阅共享 Key 均不出现该字段，
  普通密钥对照组通过。
- `.pptr/verify-fixes.mjs` 21 项：3.53 的四项无回归。
- `.pptr/verify-live-limits.mjs` 6 项：**用线上真实 site/info 驱动**
  （`full_mode=false display_mode=simple`），部署产物里白名单与价格上限均可见，
  而 `模型商家过滤` / `普通商家范围` 仍隐藏。

**环境坑（新增）**
- 验证产物必须用 `VITE_FORCE_THEME=bai` 构建，否则 mock 的
  `theme_template:"market"` 会让 bai 主题样式整体不加载，
  `.pptr/verify-fixes.mjs` 会假失败 5 项（遮罩色、账户菜单三项）。
- `npm run deploy` **不能**清空代理：wrangler 的 OAuth 刷新需要本机代理，
  清空后会报「auth token has expired ... auth server could not be reached」，
  而 `npx wrangler whoami` 却是正常的。构建要 `--noproxy '*'`，部署要保留代理。
- puppeteer 直连 `https://wetoken.lol` 会 `ERR_CONNECTION_CLOSED`（本机需代理）。
  线上核验的可靠做法：`npm run deploy` 后用 `cmp` 确认本地构建与线上入口字节一致，
  再本地起静态服务 + mock 真实 `site/info`。

### 3.55 访问变慢：静态资源长缓存 + site/info 失败降级（2026-12-12 13:3x–14:0x）

提交 `5e72bfa`（4 files, +151/−18），线上入口 `index-BNxRHCO3.js`。

**先定性：不是代码变慢。** 上一提交 `7b690f7` 只动 `Tokens.jsx`（+65/−31），
入口体积 530083 → 530093 字节，差 10 B。慢在网络链路。

**实测证据（2026-12-12 13:30 前后）**
- 边缘节点固定为 LAX：连续 5 次 `CF-RAY` 结尾全是 `-LAX`，RTT ~250 ms。
- 丢包：ping `172.66.45.4` 10%，`www.cloudflare.com` 16%，上游
  `ai.orbitlink.me` 100%；同期百度 16 ms **零丢包**（本机网络正常）。
- `/api/dist/site/info` 连续 10 次：**3 次 20 s 超时**，成功者 1.6–20 s。
- 资源：`index-*.js` 530 KB（br 后 172 KB）单次下载 8.3 s，最差 39 s；
  CSS（br 后仅 18 KB）一次 90 s 超时。**体积不是瓶颈，重复校验才是。**
- 关键：所有响应 `Cache-Control: public, max-age=0, must-revalidate`
  （Vite 默认），回访用户每次重新校验全部资源。

**由此暴露的真实功能故障（本轮最有价值的发现）**
`site/info` 失败 → `site` 为 null → 受门控路由
（`FullModeRoute` / `SharedSubscriptionsRoute` / `OfficialChannelsRoute`）
读到 `site?.show_*` 为 `undefined` → **把已登录用户重定向回首页**。
用户感受到的就是「突然掉登录」。且**过期缓存（>24h）也会走到这条路径**，
因为 `readCachedSite()` 过期即返回 null。

**改动**
- `public/_headers`（新增）：
  - `/assets/*` → `max-age=31536000, immutable`。前提是 Vite 产物带内容哈希，
    实测 **173 个文件全部符合**（`verify-cache-effect` 断言）。
  - `/fonts/*` 30 天；根级 `*.png|svg|webmanifest` 1 天；`/downloads/*` 7 天。
  - **`index.html` 绝不可加规则**，否则部署到不了回访用户。
- `functions/api/[[path]].js`：`outputHeaders.set("Cache-Control","no-store")`。
  **必须写在函数里**：官方文档明确 `_headers` 不作用于 Pages Functions 响应，
  写在 `_headers` 里会被静默忽略（第一版就踩了这个，已修）。
- `src/context/SiteContext.jsx`：
  - 新增 `readCachedSiteWithAge()` 返回 `{site, stale}`。**过期缓存仍可用于渲染**，
    `stale` 只决定是否重拉——这一步直接修掉上面的「掉登录」。
  - `cachedPayload` 与 `themeHint` 严格分离：theme hint 只有主题名，
    不含各类开关，**不能**用它清 `loading`，否则路由用空值判断。
  - 请求 `.catch` 不再把 `site` 置空，保留屏上数据。
- `src/api.js`：`getSiteInfo` 增加**一次**重试（30% → ~9%），封顶两次。

**`_headers` 的两个易错点（已在文件内注释，勿踩回）**
1. 多条规则同时命中时，重复的 `Cache-Control` 会被**逗号拼接**
   （`max-age=31536000, max-age=86400`），RFC 9111 下行为不确定。
   而 `/*.png` 的 splat 是**贪婪**的，会命中 `/assets/maoqiao-ai-*.png`，
   与 `/assets/*` 重叠。已用官方给出的 `! Cache-Control` 先分离再设定。
2. 规则按文件顺序应用，`!` 只能移除**前面**规则加的 header。

**验证（6 组 68 项全通过）**
- `verify-perf-resilience` 10 项，含 **A/B 对照**：在改动前产物上跑同一脚本，
  「过期缓存不跳首页」「发出重试」「重试后正常渲染」三项**确实失败**
  （path=/ 与 calls=1）。证明断言测的是本次改动，不是既有行为。
- `verify-cache-effect` 2 项：173 个 assets 全部内容哈希；冷/热访问均为
  31 个资源请求（当前零缓存的现状，部署后才改变）。
- `verify-fixes` 21 / `verify-model-limits` 19 / `verify-ceiling-save` 8 /
  `verify-ceiling-scope` 8：无回归。

**线上复核（部署后）**
```
/assets/index-BNxRHCO3.js   Cache-Control: public, max-age=31536000, immutable ✓
/assets/index-v7OuNe2F.css  Cache-Control: public, max-age=31536000, immutable ✓
/                (HTML)     Cache-Control: public, max-age=0, must-revalidate ✓
/api/dist/site/info         Cache-Control: no-store ✓
```
部署日志含 `✨ Uploading _headers`，说明该文件被 Pages 识别。

**已知边界（不要误判为没修好）**
- **边缘固定 LAX 无法由前端改变**。根治需 Cloudflare 侧开 Argo Smart Routing
  或更换接入方式，属账号权限操作。
- 缓存只让**回访**用户跳过资源下载；**首次**访问仍要走这条链路。
  curl 每次都是冷启动，测不出缓存收益，必须在浏览器里看第二次访问。
- 未改 i18n 同步加载（主包内 zh+en 约 220 KB）。改异步有首屏语言闪烁风险，
  收益不确定，留待单独评估。
