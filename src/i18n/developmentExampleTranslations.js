/**
 * English copy for the 13 request/response examples shown in the developer
 * center. Prose fields are translated per example; code-like fields keep their
 * original structure and only the embedded Chinese fragments are swapped via
 * EN_CODE_FRAGMENTS. Unknown English lookups fall back to the source text.
 */

export const EN_EXAMPLES = {
  'site-info': {
    title: 'Get site info',
    scope: 'Public API',
    auth: 'No auth required; must be called through the site domain',
    summary:
      'Used when initializing a custom frontend; returns public settings such as branding, registration, payment and theme.',
  },
  register: {
    title: 'Register a site user',
    scope: 'Site user API',
    auth: 'No auth required; must be called through the site domain',
    summary:
      'Username and password are required; password length is 8-20. When email verification is off, email and verification code can be omitted.',
  },
  login: {
    title: 'Log in and keep the session',
    scope: 'Site user API',
    auth: 'Returns a Cookie session after login',
    summary:
      'Subsequent user endpoints must send both the login Cookie and the New-Api-User user ID.',
    notes: [
      'Browser requests need credentials/withCredentials enabled.',
      'data.id in the login response is the value for New-Api-User.',
    ],
  },
  'create-token': {
    title: 'Create a model API key',
    scope: 'Site user API',
    auth: 'Cookie + New-Api-User',
    summary:
      'Normal keys have unlimited quota by default; key_group_id 0 means site-wide routing. The key should only be handed to the user for storage right after creation.',
  },
  'user-logs': {
    title: 'Query usage logs',
    scope: 'Site user API',
    auth: 'Cookie + New-Api-User',
    summary:
      "Times are second-level timestamps; the span cannot exceed 31 days (omit start to start at 00:00 today, omit end to run until now). Cursor paging is recommended: use cursor=first for the first page, then pass the previous page's next_cursor as cursor; without cursor it still returns total by p/page_size.",
  },
  redeem: {
    title: 'Redeem a top-up code',
    scope: 'Site user API',
    auth: 'Cookie + New-Api-User',
    summary:
      'The request field is fixed to key. On success, data is the internal quota amount added.',
  },
  chat: {
    title: 'Call Chat Completions',
    scope: 'Model call API',
    auth: 'Authorization: Bearer <API Key>',
    summary:
      'Use the key created in the previous step; the endpoint is OpenAI Chat Completions compatible.',
  },
  'oauth-login': {
    title: 'Integrate OAuth login',
    scope: 'Browser login flow',
    auth: 'No login required; relies on the same browser session Cookie',
    summary:
      'provider only supports google, x and github. The start endpoint returns 302; after the provider returns to the frontend /oauth/{provider}, the frontend passes code and state to the callback endpoint.',
    notes: [
      'The callback URL registered with the OAuth platform is the site frontend path /oauth/{provider}, not the backend /api/dist/.../callback.',
      'start and callback must keep the same session Cookie, otherwise state validation fails.',
    ],
  },
  'saas-activate': {
    title: 'Activate a package from a SaaS server',
    scope: 'SaaS internal API',
    auth: 'X-SubRouter-Saas-Activation-Token or Bearer activation key',
    summary:
      'Only callable from your own SaaS backend. The user, package and redemption code must belong to the current site; order_id is used for idempotent payment callback retries.',
    notes: [
      'Retrying with the same non-empty order_id does not redeem twice; a success returns already_activated: true.',
      'On failure check the HTTP status, success, message and code; code may be redeem_failed or activation_failed.',
      'Authorization: Bearer <activation key> also works; never put the activation key in browser frontend code.',
    ],
  },
  'announcement-unsubscribe': {
    title: 'Handle announcement email unsubscribe',
    scope: 'Email browser flow',
    auth: 'Email signature parameters user_id + token',
    summary:
      'GET only shows a confirmation page so mail scanners prefetching the link do not unsubscribe by accident; after the user confirms, a form POST is sent and the response is an HTML page.',
    notes: [
      'Do not change the GET confirmation page into a direct unsubscribe; mail security scanners may visit the link automatically.',
      'This endpoint is not a JSON API; user_id and token should come straight from the parameters in the system-generated email link.',
    ],
  },
  'customer-dashboard': {
    title: 'Read customer dashboard stats',
    scope: 'Distributor admin API',
    auth: 'Owner access_token + New-Api-User',
    summary:
      'Reads account totals, package usage, period stats, model breakdown and hourly trend for customers of your site. The time span is at most 31 days and defaults to the last 7 days; users from another site always return 404.',
    notes: [
      "The quota field uses the system's internal quota unit; convert to money on the frontend using the site currency settings.",
      'timeline aggregates all models by hour, while trend keeps the hour + model dimension, suitable for drawing your own dashboard charts.',
      'period.bucket_seconds is fixed at 3600; generated_at, created_at and query parameters are second-level Unix timestamps.',
    ],
  },
  'management-redemption': {
    title: 'Owner bulk-generate redemption codes',
    scope: 'Distributor admin API',
    auth: 'Owner access_token + New-Api-User',
    summary:
      'Must be called through the main site / console domain. amount is the USD value of a single code, and count is 1-100.',
  },
  'private-group-users': {
    title: 'Add members to a private group',
    scope: 'Distributor admin API',
    auth: 'Owner access_token + New-Api-User',
    summary:
      'Incremental add that keeps existing members. Only users belonging to the current site can be added; if validation fails for the batch, nothing is partially written.',
  },
};

const EN_CODE_FRAGMENTS = [
  ['时间跨度不能超过 31 天', 'The time span cannot exceed 31 days'],
  ['用户不存在或不属于此分站', 'User does not exist or does not belong to this site'],
  ['已停止接收该分站的公告邮件', "You have unsubscribed from this site's announcement emails"],
  ['必须让浏览器访问，不能用后端请求替用户发起', "Must be opened by the browser; do not initiate it on the user's behalf from a backend"],
  ['可选查询参数（秒级时间戳）', 'Optional query parameters (second-level timestamps)'],
  ['下一页传上一页的 next_cursor', "pass the previous page's next_cursor for the next page"],
  ['第 1 步（浏览器跳转）', 'Step 1 (browser redirect)'],
  ['第 2 步（前端 OAuth 回调页）', 'Step 2 (frontend OAuth callback page)'],
  ['<开发中心生成的密钥>', '<activation key generated in the Developer Center>'],
  ['<邮件链接中的签名>', '<signature from the email link>'],
  ['<站长 access_token>', '<owner access_token>'],
  ['<站长用户 ID>', '<owner user ID>'],
  ['注册成功', 'Registered successfully'],
  ['创建成功', 'Created successfully'],
  ['激活成功', 'Activated successfully'],
  ['兑换码已生成', 'Redemption codes generated'],
  ['添加成功', 'Added successfully'],
  ['示例经营站', 'Demo Store'],
  ['客户充值码', 'Customer top-up code'],
  ['你好！', 'Hello!'],
  ['你好', 'Hello'],
  ['无请求体', 'No request body'],
  ['可选请求头', 'Optional request header'],
  ['路径参数', 'Path parameters'],
  ['查询参数', 'Query parameters'],
  ['最大 100', 'max 100'],
];

function replaceFragments(value) {
  if (typeof value !== 'string') return value;
  let output = value;
  for (const [source, target] of EN_CODE_FRAGMENTS) {
    if (output.includes(source)) output = output.split(source).join(target);
  }
  return output;
}

/** Localize one API_EXAMPLES entry. Returns the source object for non-English. */
export function localizeExample(example, language) {
  if (!example || !String(language || '').toLowerCase().startsWith('en')) {
    return example;
  }
  const prose = EN_EXAMPLES[example.id];
  if (!prose) return example;
  return {
    ...example,
    title: prose.title || example.title,
    scope: prose.scope || example.scope,
    auth: prose.auth || example.auth,
    summary: prose.summary || example.summary,
    notes: Array.isArray(example.notes)
      ? example.notes.map((note, index) => prose.notes?.[index] || note)
      : example.notes,
    input: replaceFragments(example.input),
    request: replaceFragments(example.request),
    response: replaceFragments(example.response),
    errorResponse: replaceFragments(example.errorResponse),
  };
}
