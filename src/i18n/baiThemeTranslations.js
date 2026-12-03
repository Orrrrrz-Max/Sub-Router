/**
 * Copy for the B.AI theme.
 *
 * Kept as its own module (same pattern as siteCoreTranslations) so the theme
 * can be lifted out or reworded without touching the main locale bundles.
 * Locales without an entry fall back to English.
 */
const baiThemeTranslations = {
  zh: {
    bai: {
      nav: {
        services: '服务',
        developers: '开发者',
        more: '更多',
      },
      footer: {
        services: '服务',
        platform: '平台',
        resources: '资源',
        contact: '联系',
        tagline: '统一的多模型接入层',
      },
      hero: {
        eyebrow: '统一 API · 多模型聚合',
        titleTop: '让前沿模型',
        titleBottom: '触手可及',
        lede: '一个 API Key 接入全球主流大模型。稳定路由、透明计费、按量付费。',
        ctaPrimary: '开始使用',
        ctaSecondary: '查看定价',
        note: '注册即用 · 无需信用卡 · 兼容 OpenAI 接口',
        footline: '成为 AI 时代的模型基础设施',
      },
      ticker: {
        note: '限时优惠',
      },
      search: {
        placeholder: '你想了解哪个模型？',
        action: '搜索',
      },
      models: {
        label: '已接入模型',
      },
      declaration: '连接模型，签发密钥，承载流量。',
      home: {
        eyebrow: '统一接入层',
        title: '一个 Key，\n接入全部模型',
        cards: {
          endpoint: {
            title: '统一接入',
            desc: '一个 OpenAI 兼容端点，覆盖 GPT、Claude、Gemini、DeepSeek 等主流模型，无需逐个对接与维护。',
          },
          routing: {
            title: '智能路由',
            desc: '多节点自动故障转移，按可用性与延迟择优转发。请求不落盘，密钥按项目隔离。',
          },
          billing: {
            title: '透明计费',
            desc: '按实际 token 结算，没有最低消费，也没有闲置容量费。账单可逐条追溯与导出。',
          },
        },
        visionLabel: '平台主张',
        visionTop: '一个 Key',
        visionBottom: '接入全部',
        slides: {
          access: {
            title: '无门槛访问',
            desc: '不因地区、支付方式或注册流程被挡在门外。注册完成后，同一个接口即可调用全部主流模型。',
          },
          metering: {
            title: '可核对的账单',
            desc: '每次调用都记录模型、token 与耗时。账单可导出核对，不存在无法解释的扣费。',
          },
          reliability: {
            title: '持续可用',
            desc: '上游波动时自动切换节点与备用模型，你的业务不必为某一家服务的中断买单。',
          },
        },
        reachTitle: '模型遍布全球，\n入口只需要一个',
        reachDesc: '从第一行代码到规模化流量，同一套接口，同一份账单。',
        reachNote: '多节点部署 · 兼容 OpenAI SDK',
      },
      capabilities: {
        eyebrow: '能力',
        title: '为持续调用而设计的基础设施',
        oneTitle: '统一模型接入',
        oneDesc: '一个端点聚合主流模型，兼容 OpenAI 协议，迁移只需改一行 base_url。',
        twoTitle: '稳定路由与隐私',
        twoDesc: '多节点自动故障转移，请求不落盘，密钥按项目隔离。',
        threeTitle: '开发者优先',
        threeDesc: '完整文档、可复制的示例与 SDK，五分钟跑通第一次调用。',
        more: '了解详情',
      },
      vision: {
        eyebrow: '我们的判断',
        title: '智能，不应有边界',
        body: '最好的模型不该被地区、支付方式或注册流程挡在门外。我们把接入这一层的复杂度收走，让开发者只面对一个干净的接口。',
        oneTitle: '无边界访问',
        oneDesc: '不受地区与支付渠道限制地调用模型。',
        twoTitle: '可验证的账单',
        twoDesc: '每一次调用都可追溯、可导出、可核对。',
        threeTitle: '按量而非按席位',
        threeDesc: '只为真实消耗付费，团队规模不额外收费。',
      },
      cta: {
        title: '现在，接入你的第一个模型',
        body: '创建账号，生成密钥，第一次请求通常在五分钟内返回。',
        docs: '阅读文档',
      },
    },
  },
  en: {
    bai: {
      nav: {
        services: 'Services',
        developers: 'Developers',
        more: 'More',
      },
      footer: {
        services: 'Services',
        platform: 'Platform',
        resources: 'Resources',
        contact: 'Contact',
        tagline: 'The unified access layer for models',
      },
      hero: {
        eyebrow: 'Unified API · Multi-model routing',
        titleTop: 'Frontier models,',
        titleBottom: 'within reach.',
        lede: "One API key to the world's leading models. Resilient routing, transparent metering, pay as you go.",
        ctaPrimary: 'Get started',
        ctaSecondary: 'View pricing',
        note: 'No credit card required · OpenAI-compatible',
        footline: 'To become the model infrastructure for the AI era',
      },
      ticker: {
        note: 'Limited-time discount',
      },
      search: {
        placeholder: 'What do you want to know?',
        action: 'Search',
      },
      models: {
        label: 'Available models',
      },
      declaration: 'Connects the models, issues the keys, carries the traffic.',
      home: {
        eyebrow: 'Unified access layer',
        title: 'One key.\nEvery model.',
        cards: {
          endpoint: {
            title: 'One endpoint',
            desc: 'A single OpenAI-compatible endpoint for GPT, Claude, Gemini, DeepSeek and the rest. No per-vendor integration to maintain.',
          },
          routing: {
            title: 'Resilient routing',
            desc: 'Automatic failover across nodes, routed by availability and latency. Requests are never persisted, keys isolated per project.',
          },
          billing: {
            title: 'Transparent metering',
            desc: 'Billed on real tokens. No minimums, no idle capacity fees. Every line on the invoice can be traced and exported.',
          },
        },
        visionLabel: 'Our position',
        visionTop: 'One key',
        visionBottom: 'Every model',
        slides: {
          access: {
            title: 'Access without gates',
            desc: 'Not blocked by region, payment rail or signup flow. Once registered, one interface reaches every major model.',
          },
          metering: {
            title: 'Billing you can audit',
            desc: 'Every call records its model, tokens and latency. Export the invoice and reconcile it line by line.',
          },
          reliability: {
            title: 'Always available',
            desc: 'When an upstream degrades we fail over to another node or fallback model, so your product never absorbs the outage.',
          },
        },
        reachTitle: 'Models everywhere.\nOne way in.',
        reachDesc: 'From the first line of code to production traffic — the same interface, the same invoice.',
        reachNote: 'Multi-node deployment · OpenAI SDK compatible',
      },
      capabilities: {
        eyebrow: 'Capabilities',
        title: 'Infrastructure built for sustained inference',
        oneTitle: 'Unified model access',
        oneDesc: 'One endpoint for the leading models. OpenAI-compatible, so migration is a single base_url change.',
        twoTitle: 'Resilient routing & privacy',
        twoDesc: 'Automatic failover across nodes, requests never persisted, keys isolated per project.',
        threeTitle: 'Developer first',
        threeDesc: 'Complete docs, copy-ready examples and SDKs. First call in under five minutes.',
        more: 'Learn more',
      },
      vision: {
        eyebrow: 'Our position',
        title: 'Intelligence without borders.',
        body: "The best models shouldn't be gated by region, payment rail, or signup flow. We absorb that complexity so developers face one clean interface.",
        oneTitle: 'Borderless access',
        oneDesc: 'Call models without regional or payment constraints.',
        twoTitle: 'Verifiable billing',
        twoDesc: 'Every call traceable, exportable, reconcilable.',
        threeTitle: 'Usage, not seats',
        threeDesc: 'Pay for real consumption. Team size costs nothing extra.',
      },
      cta: {
        title: 'Make your first call',
        body: 'Create an account, issue a key, get a response in under five minutes.',
        docs: 'Read the docs',
      },
    },
  },
};

export default baiThemeTranslations;
