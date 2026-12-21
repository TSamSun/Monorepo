export type MediaSource = 'upload' | 'pexels' | 'unsplash' | 'pixabay' | 'ai' | 'svg'

export interface MediaItem {
  id: number | string
  url: string
  alt: string
  caption: string
  credit: string
  source: MediaSource
  sourceUrl: string
  author: string
  authorUsername: string
  authorUrl: string
  license: string
  providerId: string
  originalName: string
  filename: string
  width: number
  height: number
  mimeType: string
  filesize: number
  createdAt: string
}

export interface MediaInsertFields {
  alt: string
  caption: string
  credit: string
}

export interface StockItem {
  provider: 'pexels' | 'unsplash' | 'pixabay'
  id: string
  title: string
  description: string
  thumbnailUrl: string
  previewUrl: string
  width: number
  height: number
  author: string
  authorUsername: string
  authorUrl: string
  sourceUrl: string
  license: string
  licenseUrl: string
}

export interface StockProviderStatus {
  id: 'pexels' | 'unsplash' | 'pixabay'
  name: string
  configured: boolean
  enabled: boolean
  isDefault: boolean
  hasKey: boolean
  source: 'db' | 'env' | 'none'
  requiredEnv: string
  license: string
  licenseUrl: string
}

export interface AiProviderStatus {
  id: string
  name: string
  description: string
  configured: boolean
  type?: string
  model?: string
  mock?: boolean
  isDefault?: boolean
  imageSize?: string
  imageQuality?: string
  requiredEnv?: string
}

export type MediaTab = 'library' | 'stock' | 'ai'
