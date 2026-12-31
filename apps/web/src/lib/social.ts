import type { SiteSettings, SocialChannel, SocialPlacement } from '@site/shared'

export const DEFAULT_WECHAT_CHANNEL: SocialChannel = {
  id: 'wechat-default',
  platform: 'wechat',
  label: '公众号',
  accountName: 'AICOGLAB 公众号',
  qrCodeUrl: '/assets/social/wechat-qrcode.jpg',
  description: '扫码关注 AICOGLAB 公众号，获取作品更新与构建记录。',
  enabled: true,
  placements: ['footer', 'article', 'about'],
  sortOrder: 1,
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  socialChannels: [DEFAULT_WECHAT_CHANNEL],
}

const PLATFORM_LABELS: Record<string, string> = {
  wechat: '公众号',
  bilibili: '哔哩哔哩',
  xiaohongshu: '小红书',
  github: 'GitHub',
  email: '邮箱',
  other: '其他',
}

export function channelLabel(channel: SocialChannel): string {
  const label = channel.label?.trim()
  if (label) return label
  return PLATFORM_LABELS[channel.platform] || '渠道'
}

export function channelHref(channel: SocialChannel): string | null {
  const url = channel.url?.trim()
  if (url) return url
  if (channel.platform === 'email') {
    const handle = channel.handle?.trim()
    if (handle) return handle.startsWith('mailto:') ? handle : `mailto:${handle}`
  }
  return null
}

export function channelQrAlt(channel: SocialChannel): string {
  if (channel.platform === 'wechat') return '微信公众号二维码'
  return `${channelLabel(channel)}二维码`
}

export function channelQrTitle(channel: SocialChannel): string {
  if (channel.platform === 'wechat') return '关注公众号'
  return `关注${channelLabel(channel)}`
}

export function channelQrDescription(channel: SocialChannel): string {
  const description = channel.description?.trim()
  if (description) return description
  if (channel.platform === 'wechat') {
    return '扫码关注 AICOGLAB 公众号，获取作品更新与构建记录。'
  }
  return `扫码关注${channelLabel(channel)}。`
}

export function getChannelsForPlacement(
  settings: SiteSettings | null | undefined,
  placement: SocialPlacement,
): SocialChannel[] {
  const channels = (settings?.socialChannels ?? []).filter((channel) => {
    if (!channel || channel.enabled === false) return false
    return (channel.placements ?? []).includes(placement)
  })
  return channels
    .slice()
    .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0))
}

/** 二维码渠道与链接渠道分组；没有任何可用内容的渠道不产生占位。 */
export function splitSocialChannels(channels: SocialChannel[]): {
  qrChannels: SocialChannel[]
  linkChannels: SocialChannel[]
} {
  const qrChannels: SocialChannel[] = []
  const linkChannels: SocialChannel[] = []
  for (const channel of channels) {
    const qr = channel.qrCodeUrl?.trim()
    if (qr) {
      qrChannels.push(channel)
      continue
    }
    if (channelHref(channel)) {
      linkChannels.push(channel)
    }
  }
  return { qrChannels, linkChannels }
}
