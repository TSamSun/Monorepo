'use client'

import Link from 'next/link'
import React, { useCallback, useEffect, useState } from 'react'
import { Gutter, useAuth, useConfig } from '@payloadcms/ui'

/**
 * 后台首页自定义仪表盘（FEAT-003 T-004 / AC-003、AC-002 快捷入口）。
 * 经 admin.components.views.dashboard 注入替换 Payload 默认首页（ADR-003）：
 * - mount 后请求 GET /api/dashboard-stats（真实数据，禁止静态示例数字）
 * - 状态机：loading（骨架）/ error（重试按钮）/ ready
 * - 4 张统计卡整卡可点跳列表；待处理深链；快捷入口 1 击；最近更新（含草稿）
 * 契约见 docs/features/FEAT-003/03-design/details.md §2.1 / §2.3。
 */

type StatusCounts = { total: number; published: number; draft: number }
type ProviderCounts = { total: number; enabled: number; missingKey: number }
type RecentPost = {
  id: number | string
  title: string
  slug: string
  _status: string
  updatedAt: string
}
type DashboardStats = {
  posts: StatusCounts
  products: StatusCounts
  media: { total: number; missingAlt: number }
  aiProviders: ProviderCounts
  stockProviders: ProviderCounts
  recentPosts: RecentPost[]
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: DashboardStats }

const DASHBOARD_ENDPOINT = '/api/dashboard-stats'

type IconName =
  | 'doc'
  | 'box'
  | 'image'
  | 'wand'
  | 'plus'
  | 'upload'
  | 'settings'
  | 'key'
  | 'pencil'
  | 'warning'
  | 'refresh'

const ICON_PATHS: Record<IconName, string> = {
  doc: 'M6 3h7l4 4v14H6zM13 3v4h4M9 12h6M9 16h6',
  box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  image: 'M4 5h16v14H4zM8 10a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM4 16l5-4 4 3 3-2 4 3',
  wand: 'M5 19L16 8M14 4l1 2 2 1-2 1-1 2-1-2-2-1 2-1zM19 12l.7 1.3L21 14l-1.3.7L19 16l-.7-1.3L17 14l1.3-.7z',
  plus: 'M12 5v14M5 12h14',
  upload: 'M12 16V5M7 10l5-5 5 5M5 19h14',
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l1.5-1.2-1-1.8-1.8.3-1.2-1.1.3-1.8-2-.6-.7 1.7h-1.6l-.7-1.7-2 .6.3 1.8-1.2 1.1-1.8-.3-1 1.8L6.5 12 5 13.2l1 1.8 1.8-.3 1.2 1.1-.3 1.8 2 .6.7-1.7h1.6l.7 1.7 2-.6-.3-1.8 1.2-1.1 1.8.3 1-1.8z',
  key: 'M14 10a4 4 0 10-3.5 4l-4.5 4.5V20H8v-1.5h1.5V17H11l1-1M16.5 8.5h.01',
  pencil: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  warning: 'M12 3l9 17H3zM12 9v5M12 17v.5',
  refresh: 'M20 11a8 8 0 10-2.3 5.7M20 5v6h-6',
}

const DashIcon: React.FC<{ name: IconName }> = ({ name }) => (
  <svg
    className="dash-icon"
    viewBox="0 0 24 24"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={ICON_PATHS[name]} />
  </svg>
)

function formatUpdatedAt(value: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date)
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ')
  }
}

export const AdminDashboard: React.FC = () => {
  const { config } = useConfig()
  const { user } = useAuth()
  const [state, setState] = useState<LoadState>({ status: 'loading' })

  const adminRoute = (config?.routes?.admin || '/admin').replace(/\/+$/, '') || '/admin'
  const collectionPath = (slug: string) => `${adminRoute}/collections/${slug}`
  const globalPath = (slug: string) => `${adminRoute}/globals/${slug}`
  const email =
    user && typeof (user as { email?: unknown }).email === 'string'
      ? ((user as { email: string }).email as string)
      : ''

  const loadStats = useCallback(async () => {
    setState({ status: 'loading' })
    try {
      const response = await fetch(DASHBOARD_ENDPOINT, {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      })
      if (response.status === 401) {
        setState({ status: 'error', message: '登录状态已失效，请重新登录后再试。' })
        return
      }
      if (!response.ok) {
        setState({ status: 'error', message: '统计数据加载失败，请稍后重试。' })
        return
      }
      const data = (await response.json()) as DashboardStats
      setState({ status: 'ready', data })
    } catch {
      setState({ status: 'error', message: '统计数据加载失败，请检查网络后重试。' })
    }
  }, [])

  useEffect(() => {
    void loadStats()
  }, [loadStats])

  const header = (
    <header className="dash-hello">
      <div className="dash-hello__grow">
        <h1 className="dash-title">仪表盘</h1>
        <p className="dash-desc">
          {email ? `欢迎回来，${email}` : '欢迎回来'} · 站点{' '}
          <a href="https://aicoglab.com" target="_blank" rel="noreferrer">
            aicoglab.com
          </a>
        </p>
      </div>
      <Link
        className="btn btn--style-primary btn--size-medium dash-cta"
        href={`${collectionPath('posts')}/create`}
        data-ac="AC-002"
      >
        <DashIcon name="plus" />
        写文章
      </Link>
    </header>
  )

  if (state.status === 'loading') {
    return (
      <Gutter className="dashboard dash-view">
        {header}
        <div className="dash-skeleton" role="status" aria-live="polite" aria-label="正在加载统计数据">
          <div className="stat-grid">
            {[0, 1, 2, 3].map((index) => (
              <div className="dash-stat dash-stat--skeleton" key={index}>
                <span className="dash-skel dash-skel--num" />
                <span className="dash-skel dash-skel--label" />
                <span className="dash-skel dash-skel--meta" />
              </div>
            ))}
          </div>
          {/* 骨架不使用 .card 类：避免加载态卡片在数据就绪时被卸载造成 tokens 等用例读到已脱离文档的元素 */}
          <div className="dash-panel dash-panel--skeleton">
            <span className="dash-skel dash-skel--row" />
            <span className="dash-skel dash-skel--row" />
            <span className="dash-skel dash-skel--row" />
          </div>
        </div>
      </Gutter>
    )
  }

  if (state.status === 'error') {
    return (
      <Gutter className="dashboard dash-view">
        {header}
        <div className="card dash-panel dash-error" role="alert">
          <div className="dash-error__body">
            <strong>无法加载 Dashboard 数据</strong>
            <p>{state.message}</p>
          </div>
          <button
            type="button"
            className="btn btn--style-secondary btn--size-medium dash-retry"
            onClick={() => void loadStats()}
          >
            <DashIcon name="refresh" />
            重试
          </button>
        </div>
      </Gutter>
    )
  }

  const { posts, products, media, aiProviders, stockProviders, recentPosts } = state.data
  const providerTotal = aiProviders.total + stockProviders.total
  const providerMissingKey = aiProviders.missingKey + stockProviders.missingKey
  const mediaMissingAltHref = `${collectionPath('media')}?where[or][0][alt][equals]=&where[or][1][alt][exists]=false`

  const statCards: Array<{
    key: string
    href: string
    icon: IconName
    count: number
    label: string
    meta: string[]
  }> = [
    {
      key: 'posts',
      href: collectionPath('posts'),
      icon: 'doc',
      count: posts.total,
      label: '文章总数',
      meta: [`已发布 ${posts.published}`, `草稿 ${posts.draft}`],
    },
    {
      key: 'products',
      href: collectionPath('products'),
      icon: 'box',
      count: products.total,
      label: '产品总数',
      meta: [`已发布 ${products.published}`, `草稿 ${products.draft}`],
    },
    {
      key: 'media',
      href: collectionPath('media'),
      icon: 'image',
      count: media.total,
      label: '媒体素材',
      meta: [`缺 alt ${media.missingAlt}`],
    },
    {
      key: 'providers',
      href: collectionPath('ai-providers'),
      icon: 'wand',
      count: providerTotal,
      label: '供应商',
      meta: [
        `AI ${aiProviders.total}`,
        `图库 ${stockProviders.total}`,
        providerMissingKey > 0 ? `未配 Key ${providerMissingKey}` : '密钥齐备',
      ],
    },
  ]

  const quickLinks: Array<{
    key: string
    href: string
    icon: IconName
    label: string
    hint: string
  }> = [
    {
      key: 'new-post',
      href: `${collectionPath('posts')}/create`,
      icon: 'pencil',
      label: '写文章',
      hint: '进入编辑页 / 沉浸写作',
    },
    {
      key: 'upload-media',
      href: `${collectionPath('media')}/create`,
      icon: 'upload',
      label: '上传素材',
      hint: '本地 / 图库 / AI 生图',
    },
    {
      key: 'ai-providers',
      href: collectionPath('ai-providers'),
      icon: 'wand',
      label: 'AI 供应商',
      hint: '文本 / 配图 / 生图',
    },
    {
      key: 'site-settings',
      href: globalPath('site-settings'),
      icon: 'settings',
      label: '站点设置',
      hint: '社交渠道与展示位',
    },
  ]

  return (
    <Gutter className="dashboard dash-view">
      {header}

      <div className="stat-grid" data-ac="AC-003">
        {statCards.map((card) => (
          <Link
            className="dash-stat"
            data-stat={card.key}
            href={card.href}
            key={card.key}
          >
            <span className="stat__top">
              <span className="stat__num">{card.count}</span>
              <span className="stat__icon">
                <DashIcon name={card.icon} />
              </span>
            </span>
            <span className="stat__label">{card.label}</span>
            <span className="stat__meta">
              {card.meta.map((item) => (
                <span className="dash-tag" key={item}>
                  {item}
                </span>
              ))}
            </span>
          </Link>
        ))}
      </div>

      <div className="dash-cols">
        <div className="dash-col">
          <section className="card dash-panel dash-todo" data-ac="AC-003">
            <div className="dash-panel__head">
              <h2 className="dash-panel__title">待处理事项</h2>
              <span className="dash-panel__hint">按优先级排序</span>
            </div>
            <div className="todo-list">
              <div className="todo-item" data-todo="drafts">
                <span className="todo-item__ico is-warning">
                  <DashIcon name="doc" />
                </span>
                <span className="todo-item__body">
                  <strong>{posts.draft} 篇草稿尚未发布</strong>
                  <span className="todo-item__sub">
                    {recentPosts.find((post) => post._status === 'draft')
                      ? `最近：${
                          recentPosts.find((post) => post._status === 'draft')?.title || '（未命名）'
                        }`
                      : '所有文章均已发布'}
                  </span>
                </span>
                <Link
                  className="btn btn--style-secondary btn--size-small"
                  href={`${collectionPath('posts')}?where[_status][equals]=draft`}
                >
                  去处理
                </Link>
              </div>

              <div className="todo-item" data-todo="media-alt">
                <span className="todo-item__ico is-info">
                  <DashIcon name="image" />
                </span>
                <span className="todo-item__body">
                  <strong>{media.missingAlt} 个素材缺少 alt 文本</strong>
                  <span className="todo-item__sub">影响无障碍与 SEO；可补全 alt 元数据</span>
                </span>
                <Link
                  className="btn btn--style-secondary btn--size-small"
                  href={mediaMissingAltHref}
                >
                  去补全
                </Link>
              </div>

              <div className="todo-item" data-todo="ai-keys">
                <span className="todo-item__ico is-danger">
                  <DashIcon name="key" />
                </span>
                <span className="todo-item__body">
                  <strong>{providerMissingKey} 个供应商未配置 API Key</strong>
                  <span className="todo-item__sub">
                    AI 供应商 {aiProviders.missingKey} 个 · 图库供应商 {stockProviders.missingKey}{' '}
                    个；本地 Ollama 可不填 Key，Napkin 必须填写
                  </span>
                </span>
                <Link
                  className="btn btn--style-secondary btn--size-small"
                  href={collectionPath('ai-providers')}
                >
                  去配置
                </Link>
              </div>
            </div>
          </section>

          <section className="card dash-panel dash-recent" data-ac="AC-003">
            <div className="dash-panel__head">
              <h2 className="dash-panel__title">最近更新</h2>
              <Link
                className="btn btn--style-secondary btn--size-small"
                href={collectionPath('posts')}
              >
                查看全部
              </Link>
            </div>
            {recentPosts.length === 0 ? (
              <p className="dash-empty">暂无最近更新的文章</p>
            ) : (
              <div>
                {recentPosts.map((post) => (
                  <div className="recent-item" key={post.id}>
                    <span
                      className={
                        post._status === 'published'
                          ? 'recent-item__badge is-published'
                          : 'recent-item__badge is-draft'
                      }
                    >
                      {post._status === 'published' ? '已发布' : '草稿'}
                    </span>
                    <Link
                      className="recent-item__title"
                      href={`${collectionPath('posts')}/${post.id}`}
                    >
                      {post.title || '（未命名）'}
                    </Link>
                    <span className="recent-item__time">{formatUpdatedAt(post.updatedAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="dash-col">
          <section className="card dash-panel dash-quick" data-ac="AC-002">
            <div className="dash-panel__head">
              <h2 className="dash-panel__title">快捷入口</h2>
              <span className="dash-panel__hint">≤2 次点击</span>
            </div>
            <div className="quick-grid">
              {quickLinks.map((link) => (
                <Link
                  className="quick-link"
                  data-quick={link.key}
                  href={link.href}
                  key={link.key}
                >
                  <DashIcon name={link.icon} />
                  <span className="quick-link__text">
                    {link.label}
                    <small>{link.hint}</small>
                  </span>
                </Link>
              ))}
            </div>
          </section>

          <section className="card dash-panel dash-note">
            <div className="dash-panel__head">
              <h2 className="dash-panel__title">系统状态</h2>
            </div>
            <div className="dash-note__body">
              <div className="dash-note__row">
                <span>统计口径</span>
                <span>真实数据（GET /api/dashboard-stats，no-store）</span>
              </div>
              <div className="dash-note__row">
                <span>文章 / 产品</span>
                <span>已发布 {posts.published + products.published} · 草稿 {posts.draft + products.draft}</span>
              </div>
              <div className="dash-note__row">
                <span>供应商</span>
                <span>
                  已启用 {aiProviders.enabled + stockProviders.enabled} / 共 {providerTotal}
                </span>
              </div>
              <div className="dash-note__row">
                <span>媒体库</span>
                <span>
                  共 {media.total} 个素材，缺 alt {media.missingAlt} 个
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </Gutter>
  )
}
