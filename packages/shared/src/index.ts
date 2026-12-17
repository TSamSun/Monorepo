export const SITE_NAME = '个人站'
export const SITE_DESCRIPTION = '一个以内容与软件作品为核心的个人站点'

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
