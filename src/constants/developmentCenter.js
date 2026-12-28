/**
 * Data and helpers for the distributor Developer Center page (/development).
 *
 * The catalog rows and examples mirror the backend routes documented by the
 * platform's own developer center. Keep this file plain data + pure helpers
 * (no React) so it can also be checked from Node.
 *
 * Row shapes:
 *   SITE_API_CATALOG:       [category, title, method, path, auth, deprecated?]
 *   MANAGEMENT_API_CATALOG: [category, title, method, path]
 *   API_EXAMPLES:           { id, title, scope, method, path, auth, summary,
 *                             input, request, response, notes?, errorResponse? }
 * Placeholder hosts in API_EXAMPLES: https://site.example (distributor site)
 * and https://main.example (management/main site); they are replaced at render
 * time by applyOrigins().
 */

export const DEVELOPMENT_SOURCE_URL =
  (import.meta.env && import.meta.env.VITE_SOURCE_REPO_URL) ||
  "https://github.com/abingyyds/Sub-Router";

export const PLACEHOLDER_SITE_ORIGIN = "https://your-slug.subrouter.ai";
export const DEFAULT_MANAGEMENT_ORIGIN = "https://subrouter.ai";
export const DEFAULT_SUBDOMAIN_SUFFIX = "subrouter.ai";
export const DEVELOPMENT_CONSOLE_PATH = "/distributor/development";

/** Third-party origins are never trusted here; only the host is kept. */
export function normalizeOrigin(value) {
  const host = String(value || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/$/, "")
    .split("/")[0];
  return host ? `https://${host}` : "";
}

function originFromUrl(value) {
  try {
    return normalizeOrigin(new URL(String(value || "")).origin);
  } catch {
    return "";
  }
}

function resolveSubdomainSuffix(site) {
  const envSuffix =
    import.meta.env && import.meta.env.VITE_SUBDOMAIN_SUFFIX
      ? String(import.meta.env.VITE_SUBDOMAIN_SUFFIX).trim()
      : "";
  const siteSuffix = String(site?.subdomain_suffix || "").trim();
  let derived = "";
  if (!envSuffix && !siteSuffix) {
    try {
      const host = new URL(String(site?.turnstile_embed_url || "")).hostname;
      if (host && host !== "localhost") derived = host.replace(/^www\./i, "");
    } catch {
      derived = "";
    }
  }
  return (envSuffix || siteSuffix || derived || DEFAULT_SUBDOMAIN_SUFFIX)
    .replace(/^\.+/, "")
    .replace(/\/+$/, "");
}

/**
 * Work out the origins shown on the page.
 *
 * - Distributor API origin: the assigned subdomain (slug + suffix) is the most
 *   reliable target, then the verified custom domain, then the current origin.
 * - Management origin: the main console / main site. When the site info
 *   exposes turnstile_embed_url its origin is the main site; otherwise fall
 *   back to the platform default, overridable with VITE_MANAGEMENT_ORIGIN.
 * - Proxy host: the Host header a reverse proxy must preserve, matching the
 *   distributor API origin host.
 *
 * Env overrides: VITE_DIST_ORIGIN, VITE_MANAGEMENT_ORIGIN,
 * VITE_SUBDOMAIN_SUFFIX (useful for white-label deployments).
 */
export function resolveOrigins(site) {
  const envDist = normalizeOrigin(import.meta.env && import.meta.env.VITE_DIST_ORIGIN);
  const envMgmt = normalizeOrigin(
    import.meta.env && import.meta.env.VITE_MANAGEMENT_ORIGIN,
  );

  const slug = String(site?.slug || "").trim().replace(/\.+$/, "");
  const suffix = resolveSubdomainSuffix(site);
  const assignedHost = slug && suffix ? `${slug}.${suffix}` : "";
  const assignedOrigin = normalizeOrigin(assignedHost);
  const domainOrigin = normalizeOrigin(site?.domain);
  const currentOrigin =
    typeof window !== "undefined" ? normalizeOrigin(window.location.origin) : "";

  const siteOrigin =
    envDist ||
    assignedOrigin ||
    domainOrigin ||
    (site ? currentOrigin : "") ||
    PLACEHOLDER_SITE_ORIGIN;

  const managementOrigin =
    envMgmt ||
    originFromUrl(site?.turnstile_embed_url) ||
    DEFAULT_MANAGEMENT_ORIGIN;

  let proxyHost = "";
  try {
    proxyHost = new URL(siteOrigin).host;
  } catch {
    proxyHost = "your-slug.subrouter.ai";
  }

  const ready = Boolean(siteOrigin) && !siteOrigin.includes("your-slug");
  const consoleUrl = managementOrigin + DEVELOPMENT_CONSOLE_PATH;

  return {
    siteOrigin,
    managementOrigin,
    proxyHost,
    ready,
    assignedHost,
    consoleUrl,
    saasConsoleUrl: `${consoleUrl}#saas-token`,
  };
}

/** Fill the https://site.example / https://main.example placeholders. */
export function applyOrigins(value, origins) {
  if (typeof value !== "string") return value;
  const siteOrigin = origins?.siteOrigin || PLACEHOLDER_SITE_ORIGIN;
  const managementOrigin =
    origins?.managementOrigin || DEFAULT_MANAGEMENT_ORIGIN;
  return value
    .split("https://site.example")
    .join(siteOrigin)
    .split("https://main.example")
    .join(managementOrigin);
}

/** Checks used by the in-browser public API connectivity test (same-origin). */
export const DIAGNOSTIC_CHECKS = [
  { id: "siteInfo", path: "/api/dist/site/info", name: "站点信息" },
  { id: "models", path: "/api/dist/site/models", name: "模型目录" },
  { id: "packages", path: "/api/dist/site/packages", name: "套餐目录" },
];

/** Local dev / reverse-proxy snippets shown in the deployment section. */
export function buildDeploymentTemplates(origins) {
  const target = origins?.siteOrigin || PLACEHOLDER_SITE_ORIGIN;
  let host = origins?.proxyHost || "";
  if (!host) {
    try {
      host = new URL(target).host;
    } catch {
      host = "your-slug.subrouter.ai";
    }
  }

  const vite = [
    "// vite.config.js",
    "server: {",
    "  proxy: {",
    "    '/api': { target: '" + target + "', changeOrigin: true },",
    "    '/v1': { target: '" + target + "', changeOrigin: true }",
    "  }",
    "}",
  ].join("\n");

  const vercel = [
    "{",
    '  "rewrites": [',
    `    { "source": "/api/:path*", "destination": "${target}/api/:path*" },`,
    `    { "source": "/v1/:path*", "destination": "${target}/v1/:path*" },`,
    '    { "source": "/(.*)", "destination": "/index.html" }',
    "  ]",
    "}",
  ].join("\n");

  const nginxBlock = (prefix) =>
    [
      `location ${prefix} {`,
      `    proxy_pass ${target};`,
      "    proxy_ssl_server_name on;",
      `    proxy_set_header Host ${host};`,
      "    proxy_set_header X-Real-IP $remote_addr;",
      "    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;",
      "    proxy_set_header X-Forwarded-Proto $scheme;",
      "}",
    ].join("\n");

  const nginx = [nginxBlock("/api/"), "", nginxBlock("/v1/")].join("\n");

  return [
    { id: "vite", title: "Vite · vite.config.js", code: vite },
    { id: "vercel", title: "Vercel · vercel.json", code: vercel },
    { id: "nginx", title: "Nginx · location", code: nginx },
  ];
}

/**
 * Distributor public + user API catalog.
 * [category, title, method, path, auth, deprecated?]
 */
export const SITE_API_CATALOG = [
  ["站点","站点信息","GET","/api/dist/site/info","公开"],
  ["站点","模型列表","GET","/api/dist/site/models","公开"],
  ["站点","价格表","GET","/api/dist/site/pricing","公开"],
  ["站点","官方渠道","GET","/api/dist/site/official-channels","公开"],
  ["站点","官方渠道可用性","GET","/api/dist/site/official-channels/{id}/availability","公开"],
  ["站点","套餐列表","GET","/api/dist/site/packages","公开"],
  ["站点","密钥分组","GET","/api/dist/site/key-groups","可选登录"],
  ["站点","分组价格","GET","/api/dist/site/key-groups/{id}/pricing","可选登录"],
  ["站点","下级分站信息","GET","/api/dist/site/sub-distributor/info","公开"],
  ["认证","发送注册验证码","POST","/api/dist/user/email-verification","公开"],
  ["认证","用户注册","POST","/api/dist/user/register","公开"],
  ["认证","用户登录","POST","/api/dist/user/login","公开"],
  ["认证","用户登出","POST","/api/dist/user/logout","分站用户"],
  ["认证","可用的原认证因素","GET","/api/dist/user/reauth/providers","分站用户会话"],
  ["认证","敏感操作再次认证","POST","/api/dist/user/reauth","分站用户会话"],
  ["认证","OAuth 登录开始","GET","/api/dist/oauth/{provider}/start","浏览器会话"],
  ["认证","OAuth 登录回调","GET","/api/dist/oauth/{provider}/callback","浏览器会话"],
  ["邮件","公告邮件退订确认页","GET","/api/dist/user/announcement-email/unsubscribe","签名链接"],
  ["邮件","提交公告邮件退订","POST","/api/dist/user/announcement-email/unsubscribe","签名表单"],
  ["SaaS","服务端激活套餐","POST","/api/dist/internal/saas/activate","SaaS 激活密钥"],
  ["用户","个人信息","GET","/api/dist/user/self","分站用户"],
  ["用户","修改语言","PUT","/api/dist/user/language","分站用户"],
  ["用户","公告邮件偏好","PUT","/api/dist/user/announcement-email","分站用户"],
  ["用户","修改密码","PUT","/api/dist/user/password","分站用户"],
  ["用户","发送邮箱绑定验证码","POST","/api/dist/user/email/bind-verification","分站用户"],
  ["用户","绑定邮箱","PUT","/api/dist/user/email","分站用户"],
  ["用户","使用统计","GET","/api/dist/user/usage","分站用户"],
  ["用户","使用日志","GET","/api/dist/user/logs","分站用户"],
  ["用户","导出日志","GET","/api/dist/user/logs/export","分站用户"],
  ["用户","日志统计","GET","/api/dist/user/logs/stat","分站用户"],
  ["用户","异步任务","GET","/api/dist/user/tasks","分站用户"],
  ["用户","Midjourney 任务","GET","/api/dist/user/mj","分站用户"],
  ["令牌","令牌列表","GET","/api/dist/token/list","分站用户"],
  ["令牌","令牌可用模型","GET","/api/dist/token/{id}/models","分站用户"],
  ["令牌","创建令牌","POST","/api/dist/token/create","分站用户"],
  ["令牌","更新令牌","PUT","/api/dist/token/{id}","分站用户"],
  ["令牌","删除令牌","DELETE","/api/dist/token/{id}","分站用户"],
  ["官方渠道","旧令牌列表","GET","/api/dist/official-channels/{id}/tokens","已停用","deprecated"],
  ["官方渠道","旧令牌创建","POST","/api/dist/official-channels/{id}/tokens","已停用","deprecated"],
  ["官方渠道","旧令牌删除","DELETE","/api/dist/official-channels/{id}/tokens/{token_id}","已停用","deprecated"],
  ["充值","兑换码充值","POST","/api/dist/topup/redeem","分站用户"],
  ["充值","充值信息","GET","/api/dist/topup/info","分站用户"],
  ["充值","计算金额","POST","/api/dist/topup/amount","分站用户"],
  ["充值","易支付下单","POST","/api/dist/topup/pay","分站用户"],
  ["充值","Stripe 下单","POST","/api/dist/topup/stripe/pay","分站用户"],
  ["充值","Creem 下单","POST","/api/dist/topup/creem/pay","分站用户"],
  ["充值","加密货币下单","POST","/api/dist/topup/crypto/pay","分站用户"],
  ["充值","加密货币状态","GET","/api/dist/topup/crypto/status","分站用户"],
  ["充值","充值历史","GET","/api/dist/topup/history","分站用户"],
  ["套餐","订阅套餐","POST","/api/dist/package/subscribe","分站用户"],
  ["套餐","已订阅套餐","GET","/api/dist/package/subscriptions","分站用户"],
  ["发票","开票配置","GET","/api/dist/invoice/info","分站用户"],
  ["发票","开票历史","GET","/api/dist/invoice/history","分站用户"],
  ["发票","申请发票","POST","/api/dist/invoice","分站用户"],
  ["邀请返佣","邀请码","GET","/api/dist/aff","分站用户"],
  ["邀请返佣","转入余额","POST","/api/dist/aff_transfer","分站用户"],
  ["邀请返佣","收益记录","GET","/api/dist/aff_earnings","分站用户"],
  ["邀请返佣","提现记录","GET","/api/dist/aff_payouts","分站用户"],
  ["邀请返佣","申请提现","POST","/api/dist/aff_withdraw","分站用户"],
  ["邀请返佣","申请 KOL","POST","/api/dist/kol_apply","分站用户"],
  ["邀请返佣","KOL 状态","GET","/api/dist/kol_status","分站用户"],
  ["应用市场","评分汇总","GET","/api/dist/app-market/ratings","公开"],
  ["应用市场","评论列表","GET","/api/dist/app-market/reviews","公开"],
  ["应用市场","我的评论","GET","/api/dist/app-market/reviews/self","分站用户"],
  ["应用市场","创建评论","POST","/api/dist/app-market/reviews","分站用户"],
  ["应用市场","更新评论","PUT","/api/dist/app-market/reviews/{id}","分站用户"],
  ["应用市场","删除评论","DELETE","/api/dist/app-market/reviews/{id}","分站用户"],
  ["应用市场","回复评论","POST","/api/dist/app-market/reviews/{id}/replies","分站用户"],
  ["应用市场","更新回复","PUT","/api/dist/app-market/replies/{replyId}","分站用户"],
  ["应用市场","删除回复","DELETE","/api/dist/app-market/replies/{replyId}","分站用户"],
  ["下级分站","开通下级分站","POST","/api/dist/site/sub-distributor/pay","分站用户"],
  ["模型调用","Chat Completions","POST","/v1/chat/completions","API Key"],
  ["模型调用","模型列表","GET","/v1/models","API Key"],
];

/**
 * Distributor management API catalog (main site domain + distributor token).
 * [category, title, method, path]
 */
export const MANAGEMENT_API_CATALOG = [
  ["站点设置","站点详情","GET","/api/distributor/self"],
  ["站点设置","更新站点","PUT","/api/distributor/self"],
  ["站点设置","仪表盘","GET","/api/distributor/dashboard"],
  ["站点设置","域名配置","GET","/api/distributor/domain-config"],
  ["站点设置","SMTP 测试","POST","/api/distributor/smtp/test"],
  ["用户管理","用户列表","GET","/api/distributor/customers"],
  ["用户管理","客户控制台统计","GET","/api/distributor/customers/{userId}/dashboard"],
  ["用户管理","用户状态","PUT","/api/distributor/customers/{userId}/status"],
  ["用户管理","重置密码","PUT","/api/distributor/customers/{userId}/password"],
  ["用户管理","返佣比例","PUT","/api/distributor/customers/{userId}/commission"],
  ["用户管理","审核返佣申请","PUT","/api/distributor/customers/{userId}/commission-application"],
  ["下级分站","下级分站列表","GET","/api/distributor/sub-distributors"],
  ["下级分站","下级收益","GET","/api/distributor/sub-distributors/{id}/earnings"],
  ["日志财务","全站日志","GET","/api/distributor/logs"],
  ["日志财务","日志统计","GET","/api/distributor/logs/stat"],
  ["日志财务","收益记录","GET","/api/distributor/earnings"],
  ["日志财务","收益汇总","GET","/api/distributor/earnings/summary"],
  ["日志财务","发票列表","GET","/api/distributor/invoices"],
  ["日志财务","处理发票","PUT","/api/distributor/invoices/{id}"],
  ["日志财务","充值记录","GET","/api/distributor/topups"],
  ["兑换码","兑换码列表","GET","/api/distributor/redemptions"],
  ["兑换码","生成兑换码","POST","/api/distributor/redemptions"],
  ["SaaS","激活令牌","GET","/api/distributor/saas-activation-token"],
  ["SaaS","轮换激活令牌","POST","/api/distributor/saas-activation-token/rotate"],
  ["SaaS","撤销激活令牌","DELETE","/api/distributor/saas-activation-token"],
  ["模型","上架模型","GET","/api/distributor/models"],
  ["模型","全局模型","GET","/api/distributor/models/global"],
  ["模型","添加模型","POST","/api/distributor/models"],
  ["模型","批量导入","POST","/api/distributor/models/bulk-import"],
  ["模型","全局改价","PUT","/api/distributor/models/global/price"],
  ["模型","全局上下架","PUT","/api/distributor/models/global/status"],
  ["模型","全局供应商状态","PUT","/api/distributor/models/global/provider-status"],
  ["模型","更新模型","PUT","/api/distributor/models/{id}"],
  ["模型","删除模型","DELETE","/api/distributor/models/{id}"],
  ["模型","模型渠道","GET","/api/distributor/models/{id}/channels"],
  ["模型","设置模型渠道","PUT","/api/distributor/models/{id}/channels"],
  ["供应商","供应商列表","GET","/api/distributor/providers"],
  ["供应商","供应商模型","GET","/api/distributor/providers/{providerId}/models"],
  ["供应商","选择供应商模型","POST","/api/distributor/providers/{providerId}/models"],
  ["官方渠道","渠道列表","GET","/api/distributor/official-channels"],
  ["官方渠道","更新渠道","PUT","/api/distributor/official-channels/{id}"],
  ["套餐","套餐列表","GET","/api/distributor/packages"],
  ["套餐","创建套餐","POST","/api/distributor/packages"],
  ["套餐","更新套餐","PUT","/api/distributor/packages/{id}"],
  ["套餐","删除套餐","DELETE","/api/distributor/packages/{id}"],
  ["套餐","订阅记录","GET","/api/distributor/package-subscriptions"],
  ["套餐","重置套餐用量","POST","/api/distributor/package-subscriptions/{id}/reset-usage"],
  ["套餐","作废套餐","POST","/api/distributor/package-subscriptions/{id}/invalidate"],
  ["资金池","资金池信息","GET","/api/distributor/package-fund"],
  ["资金池","资金池设置","PUT","/api/distributor/package-fund/settings"],
  ["资金池","资金池充值","POST","/api/distributor/package-fund/topup"],
  ["资金池","资金池提现","POST","/api/distributor/package-fund/withdraw"],
  ["收益提现","申请提现","POST","/api/distributor/earnings/withdraw"],
  ["收益提现","提现记录","GET","/api/distributor/earnings/payouts"],
  ["密钥分组","可选模型","GET","/api/distributor/key-groups/models"],
  ["密钥分组","分组列表","GET","/api/distributor/key-groups"],
  ["密钥分组","创建分组","POST","/api/distributor/key-groups"],
  ["密钥分组","更新分组","PUT","/api/distributor/key-groups/{id}"],
  ["密钥分组","删除分组","DELETE","/api/distributor/key-groups/{id}"],
  ["私密分组","成员列表","GET","/api/distributor/key-groups/{id}/users"],
  ["私密分组","增量添加成员","POST","/api/distributor/key-groups/{id}/users"],
  ["私密分组","移除成员","DELETE","/api/distributor/key-groups/{id}/users/{userId}"],
  ["分站生命周期","申请分站","POST","/api/distributor/register"],
  ["分站生命周期","开通信息","GET","/api/distributor/register/info"],
  ["分站生命周期","付费开通","POST","/api/distributor/register/pay"],
  ["分站生命周期","订阅信息","GET","/api/distributor/subscription/info"],
  ["分站生命周期","续费","POST","/api/distributor/subscription/renew"],
  ["分站生命周期","购买折扣","POST","/api/distributor/discount/buy"],
];

/** Request/response examples. Placeholders filled by applyOrigins(). */
export const API_EXAMPLES = [
  {
    "id": "site-info",
    "title": "读取站点信息",
    "scope": "公开 API",
    "method": "GET",
    "path": "/api/dist/site/info",
    "auth": "无需鉴权，必须通过分站域名调用",
    "summary": "初始化自建前端时使用，返回品牌、注册、支付、主题等公开配置。",
    "input": "无请求体\n可选请求头: Accept-Language: zh-CN",
    "request": "curl 'https://site.example/api/dist/site/info' \\\n  -H 'Accept-Language: zh-CN'",
    "response": "{\n  \"success\": true,\n  \"data\": {\n    \"name\": \"示例经营站\",\n    \"slug\": \"demo\",\n    \"domain\": \"ai.example.com\",\n    \"logo\": \"https://cdn.example.com/logo.png\",\n    \"theme_template\": \"starter\",\n    \"registration_mode\": \"open\",\n    \"enable_topup\": true,\n    \"enable_invoice\": false,\n    \"oauth_providers\": [\"google\", \"github\"],\n    \"currency\": {\n      \"symbol\": \"¥\",\n      \"code\": \"CNY\",\n      \"exchange_rate\": 7.2\n    }\n  }\n}"
  },
  {
    "id": "register",
    "title": "注册分站用户",
    "scope": "分站用户 API",
    "method": "POST",
    "path": "/api/dist/user/register",
    "auth": "无需鉴权，必须通过分站域名调用",
    "summary": "用户名和密码必填；密码长度 8-20。邮箱验证关闭时可省略邮箱和验证码。",
    "input": "{\n  \"username\": \"demo_user\",\n  \"password\": \"strong-pass-123\",\n  \"email\": \"user@example.com\",\n  \"verification_code\": \"123456\",\n  \"aff_code\": \"INVITE123\"\n}",
    "request": "curl -X POST 'https://site.example/api/dist/user/register' \\\n  -H 'Content-Type: application/json' \\\n  -d '{\"username\":\"demo_user\",\"password\":\"strong-pass-123\",\"email\":\"user@example.com\",\"verification_code\":\"123456\",\"aff_code\":\"INVITE123\"}'",
    "response": "{\n  \"success\": true,\n  \"message\": \"注册成功\"\n}"
  },
  {
    "id": "login",
    "title": "登录并保存会话",
    "scope": "分站用户 API",
    "method": "POST",
    "path": "/api/dist/user/login",
    "auth": "登录成功后返回 Cookie 会话",
    "summary": "后续用户接口需要同时携带登录 Cookie 和 New-Api-User 用户 ID。",
    "input": "{\n  \"username\": \"demo_user\",\n  \"password\": \"strong-pass-123\"\n}",
    "request": "curl -X POST 'https://site.example/api/dist/user/login' \\\n  -H 'Content-Type: application/json' \\\n  -c dist-cookie.txt \\\n  -d '{\"username\":\"demo_user\",\"password\":\"strong-pass-123\"}'",
    "response": "{\n  \"success\": true,\n  \"message\": \"\",\n  \"data\": {\n    \"id\": 123,\n    \"username\": \"demo_user\",\n    \"role\": 1,\n    \"status\": 1,\n    \"belongs_to_distributor\": true,\n    \"distributor_id\": 8\n  }\n}",
    "notes": [
      "浏览器请求需要启用 credentials/withCredentials。",
      "登录响应中的 data.id 就是 New-Api-User 的值。"
    ]
  },
  {
    "id": "create-token",
    "title": "创建模型调用 Key",
    "scope": "分站用户 API",
    "method": "POST",
    "path": "/api/dist/token/create",
    "auth": "Cookie + New-Api-User",
    "summary": "普通 Key 默认不限额度；key_group_id 为 0 表示全站调用。Key 只应在创建后立即交给用户保存。",
    "input": "{\n  \"name\": \"production\",\n  \"type\": \"normal\",\n  \"key_group_id\": 0,\n  \"unlimited_quota\": true,\n  \"include_official_channels\": false\n}",
    "request": "curl -X POST 'https://site.example/api/dist/token/create' \\\n  -H 'Content-Type: application/json' \\\n  -H 'New-Api-User: 123' \\\n  -b dist-cookie.txt \\\n  -d '{\"name\":\"production\",\"type\":\"normal\",\"key_group_id\":0,\"unlimited_quota\":true,\"include_official_channels\":false}'",
    "response": "{\n  \"success\": true,\n  \"message\": \"创建成功\",\n  \"data\": {\n    \"id\": 902,\n    \"name\": \"production\",\n    \"key\": \"sk-example-key\",\n    \"type\": \"normal\",\n    \"include_official_channels\": false,\n    \"official_channel_id\": 0\n  }\n}"
  },
  {
    "id": "user-logs",
    "title": "查询调用日志",
    "scope": "分站用户 API",
    "method": "GET",
    "path": "/api/dist/user/logs",
    "auth": "Cookie + New-Api-User",
    "summary": "时间是秒级时间戳，跨度不能超过 31 天（不传开始时间从当天 0 点起，不传结束时间到当前时刻）。推荐游标翻页：第一页 cursor=first，之后把上一页的 next_cursor 原样作为 cursor；不传 cursor 时仍按 p/page_size 返回 total。",
    "input": "查询参数:\n  cursor=first (下一页传上一页的 next_cursor)\n  page_size=20 (最大 100)\n  type=2\n  model_name=gpt-4o-mini\n  token_name=production\n  request_id=req_xxx\n  start_timestamp=1767225600\n  end_timestamp=1767312000",
    "request": "curl 'https://site.example/api/dist/user/logs?cursor=first&page_size=20&model_name=gpt-4o-mini' \\\n  -H 'New-Api-User: 123' \\\n  -b dist-cookie.txt",
    "response": "{\n  \"success\": true,\n  \"message\": \"\",\n  \"data\": {\n    \"page_size\": 20,\n    \"has_more\": true,\n    \"next_cursor\": \"q3Zr0T…\",\n    \"items\": [\n      {\n        \"id\": 1001,\n        \"type\": 2,\n        \"model_name\": \"gpt-4o-mini\",\n        \"token_name\": \"production\",\n        \"prompt_tokens\": 12,\n        \"completion_tokens\": 26,\n        \"created_at\": 1767229200\n      }\n    ]\n  }\n}"
  },
  {
    "id": "redeem",
    "title": "兑换码充值",
    "scope": "分站用户 API",
    "method": "POST",
    "path": "/api/dist/topup/redeem",
    "auth": "Cookie + New-Api-User",
    "summary": "请求字段固定为 key。成功后的 data 是增加的内部 quota 数值。",
    "input": "{\n  \"key\": \"ABCD-EFGH-IJKL\"\n}",
    "request": "curl -X POST 'https://site.example/api/dist/topup/redeem' \\\n  -H 'Content-Type: application/json' \\\n  -H 'New-Api-User: 123' \\\n  -b dist-cookie.txt \\\n  -d '{\"key\":\"ABCD-EFGH-IJKL\"}'",
    "response": "{\n  \"success\": true,\n  \"message\": \"\",\n  \"data\": 500000\n}"
  },
  {
    "id": "chat",
    "title": "调用 Chat Completions",
    "scope": "模型调用 API",
    "method": "POST",
    "path": "/v1/chat/completions",
    "auth": "Authorization: Bearer <API Key>",
    "summary": "使用上一步创建的 Key；接口兼容 OpenAI Chat Completions。",
    "input": "{\n  \"model\": \"gpt-4o-mini\",\n  \"messages\": [\n    { \"role\": \"user\", \"content\": \"你好\" }\n  ],\n  \"stream\": false\n}",
    "request": "curl -X POST 'https://site.example/v1/chat/completions' \\\n  -H 'Authorization: Bearer sk-example-key' \\\n  -H 'Content-Type: application/json' \\\n  -d '{\"model\":\"gpt-4o-mini\",\"messages\":[{\"role\":\"user\",\"content\":\"你好\"}],\"stream\":false}'",
    "response": "{\n  \"id\": \"chatcmpl-example\",\n  \"object\": \"chat.completion\",\n  \"created\": 1767229200,\n  \"model\": \"gpt-4o-mini\",\n  \"choices\": [\n    {\n      \"index\": 0,\n      \"message\": { \"role\": \"assistant\", \"content\": \"你好！\" },\n      \"finish_reason\": \"stop\"\n    }\n  ],\n  \"usage\": {\n    \"prompt_tokens\": 8,\n    \"completion_tokens\": 4,\n    \"total_tokens\": 12\n  }\n}"
  },
  {
    "id": "oauth-login",
    "title": "接入 OAuth 登录",
    "scope": "浏览器登录流程",
    "method": "GET",
    "path": "/api/dist/oauth/{provider}/start",
    "auth": "无需登录，依赖同一浏览器会话 Cookie",
    "summary": "provider 只支持 google、x、github。开始接口返回 302；第三方回到前端 /oauth/{provider} 后，前端再把 code、state 传给 callback 接口。",
    "input": "第 1 步（浏览器跳转）:\nGET /api/dist/oauth/github/start?aff=INVITE123\n\n第 2 步（前端 OAuth 回调页）:\nGET /api/dist/oauth/github/callback?code=<code>&state=<state>",
    "request": "// 必须让浏览器访问，不能用后端请求替用户发起\nwindow.location.assign(\n  'https://site.example/api/dist/oauth/github/start?aff=INVITE123'\n);\n\n// /oauth/github 页面收到查询参数后调用\nfetch(\n  'https://site.example/api/dist/oauth/github/callback?' +\n    new URLSearchParams(window.location.search),\n  { credentials: 'include' }\n);",
    "response": "{\n  \"success\": true,\n  \"message\": \"\",\n  \"data\": {\n    \"id\": 123,\n    \"username\": \"octocat\",\n    \"role\": 1,\n    \"status\": 1,\n    \"belongs_to_distributor\": true,\n    \"distributor_id\": 8\n  }\n}",
    "notes": [
      "OAuth 平台登记的回调地址是分站前端地址 /oauth/{provider}，不是后端 /api/dist/.../callback。",
      "start 与 callback 必须保留同一会话 Cookie，否则 state 校验会失败。"
    ]
  },
  {
    "id": "saas-activate",
    "title": "SaaS 服务端激活套餐",
    "scope": "SaaS 内部 API",
    "method": "POST",
    "path": "/api/dist/internal/saas/activate",
    "auth": "X-SubRouter-Saas-Activation-Token 或 Bearer 激活密钥",
    "summary": "只能由自己的 SaaS 后端调用。用户、套餐和兑换码必须属于当前分站；order_id 用于支付回调幂等重试。",
    "input": "{\n  \"user_id\": 123,\n  \"package_id\": 42,\n  \"code\": \"ABCD-EFGH-IJKL\",\n  \"order_id\": \"saas_order_20260802_001\"\n}",
    "request": "curl -X POST 'https://site.example/api/dist/internal/saas/activate' \\\n  -H 'X-SubRouter-Saas-Activation-Token: <开发中心生成的密钥>' \\\n  -H 'Content-Type: application/json' \\\n  -d '{\"user_id\":123,\"package_id\":42,\"code\":\"ABCD-EFGH-IJKL\",\"order_id\":\"saas_order_20260802_001\"}'",
    "response": "{\n  \"success\": true,\n  \"message\": \"激活成功\",\n  \"data\": {\n    \"quota_redeemed\": 5000000,\n    \"already_activated\": false,\n    \"user_id\": 123,\n    \"package_id\": 42,\n    \"order_id\": \"saas_order_20260802_001\"\n  }\n}",
    "notes": [
      "同一个非空 order_id 重试时不会重复兑换；成功返回 already_activated: true。",
      "失败时检查 HTTP 状态、success、message 和 code；code 可能为 redeem_failed 或 activation_failed。",
      "也可使用 Authorization: Bearer <激活密钥>，不要把激活密钥放进浏览器前端。"
    ]
  },
  {
    "id": "announcement-unsubscribe",
    "title": "处理公告邮件退订",
    "scope": "邮件浏览器流程",
    "method": "POST",
    "path": "/api/dist/user/announcement-email/unsubscribe",
    "auth": "邮件签名参数 user_id + token",
    "summary": "GET 只显示确认页，防止邮件扫描器预取链接时误退订；用户确认后用表单 POST，响应是 HTML 页面。",
    "input": "Content-Type: application/x-www-form-urlencoded\n\nuser_id=123\ntoken=<邮件链接中的签名>\nlang=zh-CN",
    "request": "curl -X POST 'https://site.example/api/dist/user/announcement-email/unsubscribe' \\\n  -H 'Content-Type: application/x-www-form-urlencoded' \\\n  --data-urlencode 'user_id=123' \\\n  --data-urlencode 'token=<邮件链接中的签名>' \\\n  --data-urlencode 'lang=zh-CN'",
    "response": "HTTP/1.1 200 OK\nContent-Type: text/html; charset=utf-8\n\n<!doctype html>\n<html>...已停止接收该分站的公告邮件...</html>",
    "notes": [
      "不要把 GET 确认页改成直接退订，邮件服务的安全扫描器可能自动访问链接。",
      "该接口不是 JSON API；user_id 和 token 应直接使用系统生成的邮件链接参数。"
    ]
  },
  {
    "id": "customer-dashboard",
    "title": "读取客户控制台统计",
    "scope": "站长管理 API",
    "method": "GET",
    "path": "/api/distributor/customers/{userId}/dashboard",
    "auth": "站长 access_token + New-Api-User",
    "summary": "读取所属分站客户的账户累计、套餐用量、时段统计、模型分布和小时趋势。时间跨度最大 31 天，默认最近 7 天；跨分站用户固定返回 404。",
    "input": "路径参数:\n  userId=123\n\n可选查询参数（秒级时间戳）:\n  start_timestamp=1785600000\n  end_timestamp=1785686400",
    "request": "curl 'https://main.example/api/distributor/customers/123/dashboard?start_timestamp=1785600000&end_timestamp=1785686400'   -H 'Authorization: Bearer <站长 access_token>'   -H 'New-Api-User: <站长用户 ID>'",
    "response": "{\n  \"success\": true,\n  \"data\": {\n    \"user\": {\n      \"id\": 123,\n      \"username\": \"demo_user\",\n      \"quota\": 8000000,\n      \"used_quota\": 2000000,\n      \"package_used_quota\": 500000,\n      \"request_count\": 127\n    },\n    \"period\": {\n      \"start_timestamp\": 1785600000,\n      \"end_timestamp\": 1785686400,\n      \"bucket_seconds\": 3600,\n      \"generated_at\": 1785686401\n    },\n    \"summary\": {\n      \"request_count\": 32,\n      \"quota\": 1250000,\n      \"tokens\": 48560,\n      \"avg_rpm\": 0.022,\n      \"avg_tpm\": 33.722,\n      \"realtime_rpm\": 2,\n      \"realtime_tpm\": 1520\n    },\n    \"models\": [\n      {\n        \"model_name\": \"gpt-4o-mini\",\n        \"request_count\": 20,\n        \"quota\": 820000,\n        \"tokens\": 31200\n      }\n    ],\n    \"timeline\": [\n      {\n        \"created_at\": 1785600000,\n        \"request_count\": 4,\n        \"quota\": 120000,\n        \"tokens\": 4800\n      }\n    ],\n    \"trend\": [\n      {\n        \"model_name\": \"gpt-4o-mini\",\n        \"created_at\": 1785600000,\n        \"request_count\": 4,\n        \"quota\": 120000,\n        \"tokens\": 4800\n      }\n    ]\n  }\n}",
    "errorResponse": "HTTP 400\n{\n  \"success\": false,\n  \"message\": \"时间跨度不能超过 31 天\"\n}\n\nHTTP 404\n{\n  \"success\": false,\n  \"message\": \"用户不存在或不属于此分站\"\n}",
    "notes": [
      "quota 字段使用系统内部额度单位；前端展示金额时沿用站点的货币换算配置。",
      "timeline 是所有模型按小时汇总，trend 保留“小时 + 模型”维度，适合自行绘制控制台图表。",
      "period.bucket_seconds 固定为 3600；generated_at、created_at 和查询参数均为秒级 Unix 时间戳。"
    ]
  },
  {
    "id": "management-redemption",
    "title": "站长批量生成兑换码",
    "scope": "站长管理 API",
    "method": "POST",
    "path": "/api/distributor/redemptions",
    "auth": "站长 access_token + New-Api-User",
    "summary": "必须通过主站/控制台域名调用。amount 是单个兑换码的 USD 金额，count 为 1-100。",
    "input": "{\n  \"name\": \"客户充值码\",\n  \"amount\": 1,\n  \"count\": 10,\n  \"expired_time\": 0\n}",
    "request": "curl -X POST 'https://main.example/api/distributor/redemptions' \\\n  -H 'Authorization: Bearer <站长 access_token>' \\\n  -H 'New-Api-User: <站长用户 ID>' \\\n  -H 'Content-Type: application/json' \\\n  -d '{\"name\":\"客户充值码\",\"amount\":1,\"count\":10,\"expired_time\":0}'",
    "response": "{\n  \"success\": true,\n  \"message\": \"兑换码已生成\",\n  \"data\": {\n    \"keys\": [\"CODE-1\", \"CODE-2\"],\n    \"quota\": 500000,\n    \"total_quota\": 5000000,\n    \"amount\": 1,\n    \"total_amount\": 10\n  }\n}"
  },
  {
    "id": "private-group-users",
    "title": "私密分组添加成员",
    "scope": "站长管理 API",
    "method": "POST",
    "path": "/api/distributor/key-groups/{id}/users",
    "auth": "站长 access_token + New-Api-User",
    "summary": "增量添加，不覆盖原成员。只能添加属于当前分站的用户，整批校验失败时不会部分写入。",
    "input": "{\n  \"user_ids\": [123, 456]\n}",
    "request": "curl -X POST 'https://main.example/api/distributor/key-groups/42/users' \\\n  -H 'Authorization: Bearer <站长 access_token>' \\\n  -H 'New-Api-User: <站长用户 ID>' \\\n  -H 'Content-Type: application/json' \\\n  -d '{\"user_ids\":[123,456]}'",
    "response": "{\n  \"success\": true,\n  \"message\": \"添加成功\",\n  \"data\": {\n    \"added_count\": 2,\n    \"requested_user_ids\": [123, 456],\n    \"user_ids\": [101, 123, 456]\n  }\n}"
  },
];
