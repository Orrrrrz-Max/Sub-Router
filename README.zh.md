# SubRouter 分站前端模板

SubRouter 分销商的开源前端模板。基于 React、Vite、Tailwind CSS 和 [react-bits](https://github.com/DavidHDev/react-bits) 动画组件构建。

## 功能特性

- **4 套内置主题模板** — Starter、默认主题、暗色主题（赛博朋克）、极简主题
- **中英双语** — 根据浏览器语言自动切换
- 暗色优先的毛玻璃设计
- 丰富的动画效果：渐变文字、聚光卡片、粒子背景、极光效果
- 用户注册、登录和控制台
- API 密钥管理
- 模型定价表
- 套餐订阅
- 完全响应式
- OpenAI 兼容 API 端点展示
- **二次开发中心** — `/development` 页面集中提供接口 Origin、连通检测、请求/响应示例、完整接口目录、部署代理配置与 SaaS 激活说明

## 快速开始

```bash
# 安装依赖
npm install

# 开发服务器（端口 3001，/api 与 /v1 代理到 localhost:3000）
npm run dev

# 生产构建
npm run build
```

## 主题模板

dist-site 包含 **4 套内置主题模板**，每套有独特的视觉风格。主题由分销商在管理面板中选择，运行时动态加载。

### 可用主题

| 主题 | 值 | 描述 |
|------|-----|------|
| **Starter** | `starter` | 原始毛玻璃设计，渐变文字、聚光卡片、星光边框。靛蓝/紫色配色。 |
| **默认主题** | `default` | 极光动画背景，文字拆分动画、倾斜卡片、旋转特性文字。多彩渐变。 |
| **暗色主题** | `dark` | 赛博朋克/终端风格，粒子背景、解密文字动画、等宽字体。绿色强调色。 |
| **极简主题** | `minimal` | 简洁优雅设计，淡入动画、编号特性列表、极简边框。最大留白。 |

### 如何切换主题

#### 方式一：管理面板（推荐）

1. 登录 SubRouter 主管理面板
2. 进入 **分站设置**
3. 找到 **主题模板** 下拉框
4. 选择你喜欢的主题
5. 点击 **保存** — 立即生效

#### 方式二：API

```bash
# 通过 API 更新主题
curl -X PUT /api/distributor/self \
  -H "Content-Type: application/json" \
  -d '{"theme_template": "dark"}'
```

可选值：`starter`、`default`、`dark`、`minimal`、`clean`、`corporate`、`claude`、`aurora`、`terminal`、`market`、`maoqiu`、`bai`

> **`bai` 主题**：对齐 b.ai 的真实页面结构与交互——纯白画布、`DM Sans` 正文、顶部 36px 黑色模型跑马灯、随滚动变色的透明导航、首屏逐字打出的品牌字与自动增高输入框（回车跳转 `/pricing?q=`）、奶油色三段能力卡、点阵地球轮播、点阵世界地图与四栏页脚；移动端为全屏侧滑菜单。
> 开发环境预览：`http://localhost:3001/?preview_theme=bai`

### 部署到 Cloudflare Pages（wetoken.lol）

```bash
VITE_FORCE_THEME=bai npm run build
npx wrangler pages deploy dist --project-name wetoken-my --branch main
```

部署前必须知道的三件事：

1. **`functions/` 是 API 代理，不能丢**。`functions/api/[[path]].js` 与 `functions/v1/[[path]].js`
   必须把浏览器请求保持为同源路径，后端靠转发头识别站点：
   - `functions/api/[[path]].js` 按路径前缀分流到两个上游：`/api/dist/*` → `https://wetoken.subrouter.ai`
     （`X-Forwarded-Host: wetoken.lol`），其余 `/api/*` → `https://ai.orbitlink.me`
     （`X-Forwarded-Host: www.wetoken.lol`）。单上游写法会让登录等接口返回 403
     「该接口不能通过当前站点域名访问」。
   - `functions/v1/[[path]].js` 直连 `https://ai.orbitlink.me`（`X-Forwarded-Host: www.wetoken.lol`）；
     `/v1/*` 是 API Key 面，**不要**改走分站子域名。
   - 两个 Function 都会剥离 `cf-ipcountry` 等 GEO 头、设置 `Cache-Control: no-store`、
     把上游 302 的 `location` 改写回访客自己的 Origin。`no-store` 必须写在 Function 里：
     Cloudflare Pages 不会把 `_headers` 规则应用到 Pages Functions 生成的响应。
   - 四个上游/站点主机名可用 Pages 环境变量覆盖：`DIST_UPSTREAM`、`API_UPSTREAM`、
     `DIST_SITE_HOST`、`MAIN_SITE_HOST`（`/v1` 另有 `V1_UPSTREAM`）。
   - `npm run build` 会自动把 `functions/` 复制进 `dist/`，所以
     **不要跳过 build 直接部署旧 dist**。
2. **`VITE_FORCE_THEME=bai` 用来覆盖后端主题**。该后端 `theme_template` 仍是 `market`，
   不设这个变量，部署上去显示的是 market 主题。想改回由后端控制，去掉变量重新构建即可。
3. **中国大陆访问会被后端拦截**（`dist_site_mainland_china_access_block_enabled: true`），
   这是后端配置，与本前端无关。需要放行请在后台关闭该开关。
> 字体：`public/fonts/dm-sans-*.woff2`、`public/fonts/instrument-serif-400.woff2`（均为 OFL 授权，可商用）。

### 二次开发中心（`/development`）

`/development` 是一级路由（`/distributor/development` 会重定向到这里），入口在页头导航
（`bai` 主题在「开发者」下拉内）、页脚「资源」列以及 `/docs` 页头按钮。页面内容全部来自
`src/constants/developmentCenter.js`（数据与纯函数）与 `src/i18n/development*.js`（中英翻译），
修改接口目录或示例时只需改这一处：

| 区块 | 内容 |
|------|------|
| 接入地址 `#integration` | 分站 API Origin、站长管理 Origin、代理 Host，均由 `resolveOrigins(site)` 推导，可复制 |
| 连通检测 `#diagnostics` | 浏览器同源请求 `/api/dist/site/info`、`/api/dist/site/models`、`/api/dist/site/packages`，显示 HTTP 状态、耗时与错误信息 |
| 请求与响应 `#api-examples` | 13 个真实调用示例（cURL / JavaScript），搜索框同时过滤示例与下方接口目录 |
| 鉴权方式 `#api-auth` | 公开 / 分站用户 / 站长管理 / SaaS 内部四类接口的鉴权速查 |
| 接口目录 `#api-catalog` | 分站公开与用户 API（73 条）、站长管理 API（68 条），含 410 已停用标记与 `success` 约定说明 |
| 部署代理 `#deployment` | Vite、Vercel、Nginx 三份同源代理模板（真实 Origin 已代入）与常用命令 |
| SaaS 激活 `#saas-token` | 只读说明与主站开发中心外链（分站页面不会请求或展示激活密钥） |

连通检测只使用同源相对路径（`fetch('/api/dist/...')`），不直接跨域请求分站子域名：
后端带 Origin 的 GET 响应不回 `Access-Control-Allow-Origin`，跨域探测在浏览器里必然失败。
部署模板中 `https://site.example` / `https://main.example` 会由 `applyOrigins()` 替换为当前推导出的
真实 Origin；`VITE_DIST_ORIGIN`、`VITE_MANAGEMENT_ORIGIN`、`VITE_SUBDOMAIN_SUFFIX` 可在构建时覆盖。

### 工作原理

所有 13 套主题编译到同一个构建中。dist-site 从 `/api/dist/site/info` 接口读取 `theme_template` 字段，通过 React lazy loading 动态加载对应的 Layout 和 Home 组件。共享页面（登录、注册、控制台、令牌、定价、套餐）在所有主题中保持一致，配色由 `index.css` 里各 `theme-*` 的 `--page-*` / `--brand-*` 令牌统一驱动。

## 国际化（i18n）

dist-site 支持 **中文 (zh)** 和 **英文 (en)**，自动检测浏览器语言。

- 翻译文件：`src/i18n/locales/en.json` 和 `src/i18n/locales/zh.json`
- 使用 [i18next](https://www.i18next.com/) + [react-i18next](https://react.i18next.com/)
- 从 `navigator.language` 自动检测语言
- 不支持的语言回退到英文

### 添加新语言

1. 复制 `src/i18n/locales/en.json` 到 `src/i18n/locales/{lang}.json`
2. 翻译所有值
3. 在 `src/i18n/index.js` 中导入：
   ```js
   import fr from './locales/fr.json';
   // 添加到 resources：
   resources: { en, zh, fr },
   ```

## 自定义主题

### 创建自定义主题

1. 创建新目录：`src/themes/my-theme/`
2. 创建 `Layout.jsx` 和 `Home.jsx`（从现有主题复制）
3. 在 `src/context/ThemeContext.jsx` 中注册：
   ```js
   const themeRegistry = {
     // ... 现有主题
     'my-theme': {
       Home: React.lazy(() => import('../themes/my-theme/Home')),
       Layout: React.lazy(() => import('../themes/my-theme/Layout')),
     },
   };
   ```
4. 在管理面板的下拉框 `web/src/pages/Setting/DistributorSettings.jsx` 中添加选项
5. 运行 `npm run build`

## 技术栈

- [React 18](https://react.dev) + [Vite](https://vitejs.dev)
- [Tailwind CSS](https://tailwindcss.com)
- [motion/react](https://motion.dev) (Framer Motion)
- [i18next](https://www.i18next.com/) + [react-i18next](https://react.i18next.com/)
- [OGL](https://github.com/oframe/ogl) (WebGL 极光/粒子效果)
- [react-hot-toast](https://react-hot-toast.com)
- [react-bits](https://github.com/DavidHDev/react-bits) 动画组件

## 许可证

MIT
