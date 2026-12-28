/**
 * Copy for the developer center page (/development).
 *
 * Kept as its own module (same pattern as apiDocsTranslations / baiThemeTranslations)
 * so the page can be reworded without touching the main locale bundles.
 * Locales without an entry fall back to English.
 */
const developmentTranslations = {
  zh: {
    'nav.development': '开发中心',
    'development.eyebrow': '分站开发者工具',
    'development.title': '二次开发中心',
    'development.subtitle':
      '这里集中提供真实接口地址、鉴权规则、请求与响应示例、连通检测和部署代理配置。',
    'development.sourceLink': '查看前端源码',
    'development.nav.label': '开发中心导航',
    'development.nav.integration': '接入地址',
    'development.nav.diagnostics': '连通检测',
    'development.nav.examples': '请求响应',
    'development.nav.catalog': '接口目录',
    'development.nav.deployment': '部署代理',
    'development.nav.saas': 'SaaS 激活',
    'development.sidebar.title': '本页目录',

    'development.integration.title': '接入地址',
    'development.integration.desc':
      '分站公开与用户 API 必须通过分站域名调用；站长管理 API 必须通过当前主站/控制台域名调用。',
    'development.integration.siteOrigin': '分站 API Origin',
    'development.integration.siteOriginHint':
      '用于 /api/dist/* 和 /v1/*。系统分配子域名最稳定，也可使用已生效的自定义域名。',
    'development.integration.managementOrigin': '站长管理 Origin',
    'development.integration.managementOriginHint':
      '用于 /api/distributor/*。不要把站长 access_token 发送到分站前端或浏览器。',
    'development.integration.proxyHost': '代理 Host',
    'development.integration.proxyHostHint':
      'Nginx 等反向代理必须保留此 Host，后端依靠它识别当前分站。',
    'development.integration.copyAddress': '复制地址',
    'development.integration.caution':
      '自建 SPA 的 axios/fetch baseURL 保持为空，统一通过同源 /api/* 和 /v1/* 反向代理。直接在前端写跨域后端地址会影响 Cookie 会话和分站识别。',

    'development.diagnostics.title': '公开 API 连通检测',
    'development.diagnostics.desc':
      '从当前浏览器通过同源相对路径请求本站公开 API，确认 Host 识别、路由和 JSON 返回均正常。',
    'development.diagnostics.run': '开始检测',
    'development.diagnostics.running': '检测中…',
    'development.diagnostics.empty':
      '尚未检测。点击“开始检测”后会显示真实 HTTP 状态和耗时。',
    'development.diagnostics.requestFailed': '请求失败',
    'development.diagnostics.timeout': '请求超时',
    'development.diagnostics.check.siteInfo': '站点信息',
    'development.diagnostics.check.models': '模型目录',
    'development.diagnostics.check.packages': '套餐目录',
    'development.diagnostics.passed': '全部通过',
    'development.diagnostics.partial': '部分异常',

    'development.examples.title': '请求与响应示例',
    'development.examples.desc':
      '示例字段已按当前后端控制器和分站前端的真实调用方式整理。',
    'development.examples.searchPlaceholder': '搜索接口、功能或路径',
    'development.examples.searchLabel': '搜索调用示例与接口目录',
    'development.examples.input': '输入',
    'development.examples.output': '输出（200 示例）',
    'development.examples.errorOutput': '错误输出示例',
    'development.examples.empty': '没有匹配的调用示例',
    'development.examples.emptyHint': '试试更短的关键词，或清空搜索查看全部示例。',

    'development.auth.title': '鉴权方式',
    'development.auth.public.title': '公开接口',
    'development.auth.public.desc': '直接通过分站域名调用，不需要 Cookie 或 Key。',
    'development.auth.user.title': '分站用户接口',
    'development.auth.user.desc':
      '先登录保存 Cookie，后续同时发送 Cookie 与 New-Api-User。',
    'development.auth.admin.title': '站长管理接口',
    'development.auth.admin.desc':
      '通过主站域名调用，发送站长 access_token 与 New-Api-User。',
    'development.auth.saas.title': 'SaaS 内部接口',
    'development.auth.saas.desc':
      '通过分站域名调用，只能在服务端发送开发中心生成的激活密钥。',

    'development.catalog.title': '完整接口目录',
    'development.catalog.desc':
      '目录与当前路由表同步；上方搜索会同时过滤示例和目录。',
    'development.catalog.reauth':
      '绑定或替换恢复邮箱、没有密码的账号首次设置密码，以及启用新2FA，必须再次验证已有认证因素。先 GET /api/dist/user/reauth/providers，再 POST /api/dist/user/reauth，action 分别为 email_bind、password_set 或 twofa_enable。method=password/2fa 使用原密码或验证码；method=oauth 使用已绑定 provider，保留同一 Cookie 完成返回的 authorization_url 回调。成功获得的 grant 仅限当前会话、该动作、5分钟内使用一次；提交变更时放在 X-Sensitive-Action-Grant 请求头。2FA设置和启用两次请求都携带同一 grant，设置仅检查，最终启用才消费。验证新邮箱的验证码或新生成的TOTP不能代替原因素认证。不要把 grant 放在 URL 或持久存储中。',
    'development.catalog.siteTitle': '分站公开与用户 API',
    'development.catalog.managementTitle': '站长管理 API',
    'development.catalog.col.category': '分类',
    'development.catalog.col.feature': '功能',
    'development.catalog.col.method': '方法',
    'development.catalog.col.endpoint': '接口',
    'development.catalog.col.auth': '鉴权',
    'development.catalog.deprecated': '410 已停用',
    'development.catalog.empty': '没有匹配的接口',
    'development.catalog.deprecatedNotice1':
      '旧官方渠道令牌接口当前固定返回 410。新接入请统一使用',
    'development.catalog.deprecatedNotice2':
      '，并通过 type、official_channel_id 或 include_official_channels 配置路由。',
    'development.catalog.successNotice':
      '所有 JSON 业务响应都应先判断 success。部分业务校验失败仍会返回 HTTP 200，并通过 success: false 与 message 给出原因；模型调用接口则使用 OpenAI 兼容错误结构。',

    'development.deployment.title': '本地开发与部署代理',
    'development.deployment.desc':
      '源码安装后选择与部署环境对应的配置。三个方案都会把浏览器请求保持为同源路径。',
    'development.deployment.commands': '常用命令',

    'development.saas.title': 'SaaS 自动激活',
    'development.saas.desc':
      '供受信任的 SaaS 系统为客户自动兑换分站套餐。密钥仅在生成时显示一次，轮换后旧密钥立即失效。',
    'development.saas.manageTitle': '激活密钥在主站控制台管理',
    'development.saas.manageDesc':
      '生成、轮换和撤销激活密钥需要站长身份，只能在主站/控制台的开发中心完成。分站页面不会读取或展示激活密钥。',
    'development.saas.consoleAddress': '主站开发中心地址',
    'development.saas.openConsole': '前往主站开发中心',
    'development.saas.copyConsole': '复制地址',
    'development.saas.caution':
      '激活密钥只能在受信任的 SaaS 服务端使用，通过 X-SubRouter-Saas-Activation-Token 或 Authorization: Bearer 发送；不要放进分站前端或浏览器。',
    'development.saas.exampleHint':
      '服务端调用示例见上方「SaaS 服务端激活套餐」。',
  },
  en: {
    'nav.development': 'Developer Center',
    'development.eyebrow': 'Distributor developer tools',
    'development.title': 'Developer Center',
    'development.subtitle':
      'Real API origins, authentication rules, request and response examples, connectivity checks and proxy configuration for building on this distributor site.',
    'development.sourceLink': 'View frontend source',
    'development.nav.label': 'Developer Center navigation',
    'development.nav.integration': 'Origins',
    'development.nav.diagnostics': 'Connectivity',
    'development.nav.examples': 'Examples',
    'development.nav.catalog': 'API catalog',
    'development.nav.deployment': 'Deployment proxy',
    'development.nav.saas': 'SaaS activation',
    'development.sidebar.title': 'On this page',

    'development.integration.title': 'API origins',
    'development.integration.desc':
      'Distributor public and user APIs must be called through the distributor domain; owner management APIs must be called through the main site / console domain.',
    'development.integration.siteOrigin': 'Distributor API origin',
    'development.integration.siteOriginHint':
      'Used for /api/dist/* and /v1/*. The assigned subdomain is the most stable option; a verified custom domain also works.',
    'development.integration.managementOrigin': 'Owner management origin',
    'development.integration.managementOriginHint':
      'Used for /api/distributor/*. Never send the owner access_token to the distributor frontend or a browser.',
    'development.integration.proxyHost': 'Proxy Host',
    'development.integration.proxyHostHint':
      'Reverse proxies such as Nginx must preserve this Host; the backend uses it to identify the current distributor site.',
    'development.integration.copyAddress': 'Copy address',
    'development.integration.caution':
      'Keep the axios/fetch baseURL empty in a custom SPA and proxy /api/* and /v1/* same-origin. Calling a cross-origin backend address directly from the frontend breaks Cookie sessions and distributor detection.',

    'development.diagnostics.title': 'Public API connectivity check',
    'development.diagnostics.desc':
      "Sends same-origin requests to this site's public APIs from the current browser to confirm Host detection, routing and JSON responses.",
    'development.diagnostics.run': 'Run check',
    'development.diagnostics.running': 'Checking…',
    'development.diagnostics.empty':
      'Not checked yet. Click "Run check" to see the real HTTP status and latency.',
    'development.diagnostics.requestFailed': 'Request failed',
    'development.diagnostics.timeout': 'Request timed out',
    'development.diagnostics.check.siteInfo': 'Site info',
    'development.diagnostics.check.models': 'Model catalog',
    'development.diagnostics.check.packages': 'Package catalog',
    'development.diagnostics.passed': 'All passed',
    'development.diagnostics.partial': 'Some failed',

    'development.examples.title': 'Request & response examples',
    'development.examples.desc':
      'Examples follow the real calling conventions of the current backend controllers and the distributor frontend.',
    'development.examples.searchPlaceholder': 'Search endpoints, features or paths',
    'development.examples.searchLabel': 'Search examples and the API catalog',
    'development.examples.input': 'Input',
    'development.examples.output': 'Output (200 example)',
    'development.examples.errorOutput': 'Error output example',
    'development.examples.empty': 'No matching examples',
    'development.examples.emptyHint':
      'Try a shorter keyword or clear the search to see all examples.',

    'development.auth.title': 'Authentication',
    'development.auth.public.title': 'Public endpoints',
    'development.auth.public.desc':
      'Called directly through the distributor domain; no Cookie or key required.',
    'development.auth.user.title': 'Distributor user endpoints',
    'development.auth.user.desc':
      'Log in first to keep the Cookie, then send both the Cookie and New-Api-User.',
    'development.auth.admin.title': 'Owner management endpoints',
    'development.auth.admin.desc':
      'Called through the main site domain with the owner access_token and New-Api-User.',
    'development.auth.saas.title': 'SaaS internal endpoints',
    'development.auth.saas.desc':
      'Called through the distributor domain; the activation key generated in the Developer Center may only be sent from a server.',

    'development.catalog.title': 'Full API catalog',
    'development.catalog.desc':
      'The catalog follows the current route table; the search above filters both examples and the catalog.',
    'development.catalog.reauth':
      'Binding or replacing a recovery email, setting a password for the first time on an account without one, and enabling a new 2FA method all require re-verifying an existing authentication factor. First call GET /api/dist/user/reauth/providers, then POST /api/dist/user/reauth with action set to email_bind, password_set or twofa_enable. method=password/2fa uses the current password or verification code; method=oauth uses a bound provider and keeps the same Cookie while completing the returned authorization_url callback. A successful grant is limited to the current session, that action, and one use within 5 minutes; send it in the X-Sensitive-Action-Grant header when submitting the change. Both the 2FA setup and enable requests carry the same grant; setup only checks it and the final enable consumes it. A verification code for the new email or a freshly generated TOTP cannot replace the original factor check. Do not put the grant in a URL or persistent storage.',
    'development.catalog.siteTitle': 'Distributor public & user API',
    'development.catalog.managementTitle': 'Owner management API',
    'development.catalog.col.category': 'Category',
    'development.catalog.col.feature': 'Feature',
    'development.catalog.col.method': 'Method',
    'development.catalog.col.endpoint': 'Endpoint',
    'development.catalog.col.auth': 'Auth',
    'development.catalog.deprecated': '410 retired',
    'development.catalog.empty': 'No matching endpoints',
    'development.catalog.deprecatedNotice1':
      'The legacy official-channel token endpoints always return 410. For new integrations use',
    'development.catalog.deprecatedNotice2':
      ' and configure routing through type, official_channel_id or include_official_channels.',
    'development.catalog.successNotice':
      'Always check success first on JSON business responses. Some business validation failures still return HTTP 200 and explain the reason through success: false and message; model call endpoints use the OpenAI-compatible error structure instead.',

    'development.deployment.title': 'Local development & deployment proxy',
    'development.deployment.desc':
      'After installing from source, pick the config that matches your deployment. All three keep browser requests on same-origin paths.',
    'development.deployment.commands': 'Common commands',

    'development.saas.title': 'SaaS auto activation',
    'development.saas.desc':
      'Lets a trusted SaaS system redeem distributor packages for customers automatically. The key is shown only once at generation, and rotating it invalidates the old key immediately.',
    'development.saas.manageTitle': 'Activation keys are managed in the main console',
    'development.saas.manageDesc':
      'Generating, rotating and revoking an activation key requires an owner session and can only be done in the developer center of the main site / console. This distributor page never reads or displays the key.',
    'development.saas.consoleAddress': 'Main developer center URL',
    'development.saas.openConsole': 'Open main Developer Center',
    'development.saas.copyConsole': 'Copy address',
    'development.saas.caution':
      'The activation key may only be used from a trusted SaaS server, sent via X-SubRouter-Saas-Activation-Token or Authorization: Bearer. Never place it in distributor frontend code or a browser.',
    'development.saas.exampleHint':
      'See "Activate a package from a SaaS server" above for a server-side call example.',
  },
};

export default developmentTranslations;
