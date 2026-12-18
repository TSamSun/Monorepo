export type MediaSource = 'upload' | 'pexels' | 'unsplash' | 'ai' | 'svg'

export interface MediaItem {
  id: number | string
  url: string
  alt: string
  caption: string
  credit: string
  source: MediaSource
  sourceUrl: string
  author: string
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
  provider: 'pexels' | 'unsplash'
  id: string
  title: string
  description: string
  thumbnailUrl: string
  previewUrl: string
  width: number
  height: number
  author: string
  authorUrl: string
  sourceUrl: string
  license: string
  licenseUrl: string
}

export interface StockProviderStatus {
  id: 'pexels' | 'unsplash'
  name: string
  configured: boolean
  requiredEnv: string
  license: string
  licenseUrl: string
}

export interface AiProviderStatus {
  id: string
  name: string
  description: string
  configured: boolean
  requiredEnv?: string
}

export type MediaTab = 'library' | 'stock' | 'ai' | 'svg'
