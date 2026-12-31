export const SITE_NAME = 'AICOGLAB'
export const SITE_DESCRIPTION = 'AICOGLAB 的个人站：左手人文，右手科技。'

export const SUPPORTED_LOCALES = ['zh', 'en'] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'zh'

export const ADMIN_PATH = '/admin'

export interface ServiceHealth {
  ok: boolean
  service: string
}

export function isSupportedLocale(value: string): value is Locale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(value)
}

export function normalizeLocale(value: string | null | undefined): Locale {
  if (value && isSupportedLocale(value)) {
    return value
  }
  return DEFAULT_LOCALE
}

export type ContentStatus = 'draft' | 'published'
export type ContentFormat = 'lexical' | 'markdown'

export { renderMarkdown } from './markdown'
export {
  buildFigureHtml,
  cleanFigcaptionHtml,
  cleanFigureCredit,
  cleanFigureText,
  decodeFigureEntities,
  escapeFigureHtml,
  formatFigureCredit,
  normalizeFigureAlt,
  normalizeFigureCaption,
  normalizeFigureCredit,
  parseFigureHtml,
  stripFigureHtmlTags,
  type CleanFigureTextOptions,
  type FigureParts,
} from './figure'

export interface SeoFields {
  metaTitle?: string | null
  metaDescription?: string | null
  ogImage?: string | null
  noindex?: boolean | null
}

/** Payload Lexical richText JSON（仅声明前端渲染所需的最小结构） */
export interface LexicalNode {
  type?: string
  tag?: string
  listType?: string
  format?: number | string
  text?: string
  url?: string
  fields?: {
    url?: string
    newTab?: boolean
  }
  children?: LexicalNode[]
  [key: string]: unknown
}

export interface LexicalContent {
  root?: LexicalNode
}

export interface PostSummary {
  id: number | string
  title: string
  slug: string
  excerpt?: string | null
  coverUrl?: string | null
  coverAlt?: string | null
  tags?: string[] | null
  seo?: SeoFields | null
  publishedAt?: string | null
  _status?: ContentStatus
  createdAt?: string
  updatedAt?: string
}

export interface PostDetail extends PostSummary {
  contentFormat?: ContentFormat | null
  content?: LexicalContent | null
  contentMarkdown?: string | null
}

export interface ProductFeature {
  id?: string
  text?: string | null
}

export interface ProductScreenshot {
  id?: string
  url?: string | null
  alt?: string | null
}

export interface ProductSummary {
  id: number | string
  name: string
  slug: string
  summary?: string | null
  /** FEAT-006 T-001：作品链接（必填，仅 http/https；前台「访问作品」外链） */
  linkUrl?: string | null
  /** FEAT-006 T-001：排序（数字、可空；值小者优先，空值按发布时间倒序排在后面） */
  sortOrder?: number | null
  coverUrl?: string | null
  coverAlt?: string | null
  tags?: string[] | null
  features?: ProductFeature[] | null
  screenshots?: ProductScreenshot[] | null
  videoUrl?: string | null
  pricingRef?: string | null
  downloadUrl?: string | null
  downloadLabel?: string | null
  seo?: SeoFields | null
  publishedAt?: string | null
  _status?: ContentStatus
  createdAt?: string
  updatedAt?: string
}

export interface ProductDetail extends ProductSummary {
  description?: LexicalContent | null
}

export interface PreviewTokenResponse {
  token: string
  expiresIn: number
  previewUrl: string
}

export type SocialPlatform =
  | 'wechat'
  | 'bilibili'
  | 'xiaohongshu'
  | 'github'
  | 'email'
  | 'other'

export type SocialPlacement = 'footer' | 'article' | 'about'

export interface SocialChannel {
  id?: string
  platform: SocialPlatform
  label?: string | null
  accountName?: string | null
  handle?: string | null
  url?: string | null
  qrCodeUrl?: string | null
  description?: string | null
  enabled?: boolean | null
  placements?: SocialPlacement[] | null
  sortOrder?: number | null
}

export interface SiteSettings {
  socialChannels?: SocialChannel[] | null
}
