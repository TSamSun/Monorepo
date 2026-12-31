import crypto from 'node:crypto'
import { lookup } from 'node:dns/promises'
import net from 'node:net'
import type { Payload } from 'payload'

import { decryptSecret } from './ai-provider-crypto'

export type AiProviderType = 'openai-compatible' | 'openai-images' | 'anthropic' | 'napkin'
export type AiCapability = 'text' | 'figure' | 'image'

export class AiProviderError extends Error {
  status: number
  code: string

  constructor(message: string, status = 400, code = 'AI_PROVIDER_ERROR') {
    super(message)
    this.name = 'AiProviderError'
    this.status = status
    this.code = code
  }
}

export interface AiProviderRecord {
  id: number | string
  name: string
  type: AiProviderType
  baseUrl: string
  model: string
  capabilities: AiCapability[]
  enabled: boolean
  defaultText: boolean
  defaultFigure: boolean
  defaultImage?: boolean
  imageSize?: string
  imageQuality?: string
  sortOrder: number
  apiKeyEncrypted?: string
  apiKeyLast4?: string
  apiKeyInput?: string
}

export interface ResolvedAiProvider {
  id: string
  recordId?: number | string
  name: string
  type: AiProviderType
  baseUrl: string
  model: string
  apiKey: string
  capabilities: AiCapability[]
  enabled: boolean
  defaultText: boolean
  defaultFigure: boolean
  defaultImage: boolean
  imageSize: string
  imageQuality: string
  sortOrder: number
  source: 'db' | 'env' | 'mock'
  mock: boolean
}

export interface PublicAiProvider {
  id: string
  name: string
  type: AiProviderType
  model: string
  mock: boolean
  isDefault: boolean
  capabilities: AiCapability[]
  source: 'db' | 'env' | 'mock'
}

const PROVIDER_COLLECTION = 'ai-providers'
const DEFAULT_NAPKIN_BASE_URL = 'https://api.napkin.ai'
const DEFAULT_OPENAI_IMAGES_BASE_URL = 'https://api.openai.com/v1'
const DEFAULT_TIMEOUT_MS = 30_000
export const DEFAULT_IMAGE_SIZE = '1024x1024'
export const DEFAULT_IMAGE_QUALITY = 'auto'

export function normalizeProviderType(value: unknown): AiProviderType {
  return value === 'anthropic' ||
    value === 'napkin' ||
    value === 'openai-compatible' ||
    value === 'openai-images'
    ? value
    : 'openai-compatible'
}

export function normalizeCapabilities(value: unknown): AiCapability[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? [value] : []
  const result: AiCapability[] = []
  for (const item of raw) {
    if (item === 'text' || item === 'figure' || item === 'image') {
      if (!result.includes(item)) result.push(item)
    }
  }
  return result
}

export function normalizeImageSize(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : ''
  return raw || DEFAULT_IMAGE_SIZE
}

export function normalizeImageQuality(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : ''
  return raw || DEFAULT_IMAGE_QUALITY
}

export function defaultBaseUrlForType(type: AiProviderType): string {
  if (type === 'napkin') return DEFAULT_NAPKIN_BASE_URL
  if (type === 'anthropic') return 'https://api.anthropic.com/v1'
  if (type === 'openai-images') return DEFAULT_OPENAI_IMAGES_BASE_URL
  return ''
}

export function normalizeBaseUrl(type: AiProviderType, value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '')
  return trimmed || defaultBaseUrlForType(type)
}

function parseTimeoutMs(rawEnv?: string, fallback = DEFAULT_TIMEOUT_MS): number {
  const raw = Number(rawEnv)
  if (!Number.isFinite(raw) || raw <= 0) return fallback
  return Math.min(180_000, Math.max(5_000, Math.round(raw)))
}

export function getProviderTimeoutMs(provider: ResolvedAiProvider): number {
  if (provider.type === 'napkin') {
    return parseTimeoutMs(process.env.NAPKIN_TIMEOUT_MS, 90_000)
  }
  return parseTimeoutMs(process.env.AI_TEXT_TIMEOUT_MS, DEFAULT_TIMEOUT_MS)
}

function isEnvMockMode(): boolean {
  const provider = (process.env.AI_TEXT_PROVIDER || '').trim().toLowerCase()
  const mockFlag = (process.env.AI_TEXT_MOCK || '').trim().toLowerCase()
  return provider === 'mock' || mockFlag === 'true' || mockFlag === '1'
}

/** 从环境变量合成兜底供应商（数据库没有供应商记录或某能力无可用供应商时使用）。 */
export function getEnvProviders(): ResolvedAiProvider[] {
  const providers: ResolvedAiProvider[] = []
  if (isEnvMockMode()) {
    providers.push({
      id: 'env-mock',
      name: 'Mock 演示',
      type: 'openai-compatible',
      baseUrl: '',
      model: 'mock-text-v1',
      apiKey: '',
      capabilities: ['text', 'figure'],
      enabled: true,
      defaultText: true,
      defaultFigure: true,
      defaultImage: false,
      imageSize: DEFAULT_IMAGE_SIZE,
      imageQuality: DEFAULT_IMAGE_QUALITY,
      sortOrder: 0,
      source: 'mock',
      mock: true,
    })
  } else {
    const baseUrl = (process.env.AI_TEXT_BASE_URL || '').trim()
    const apiKey = (process.env.AI_TEXT_API_KEY || '').trim()
    const model = (process.env.AI_TEXT_MODEL || '').trim()
    if (baseUrl && apiKey && model) {
      providers.push({
        id: 'env-deepseek',
        name: 'DeepSeek',
        type: 'openai-compatible',
        baseUrl: normalizeBaseUrl('openai-compatible', baseUrl),
        model,
        apiKey,
        capabilities: ['text', 'figure'],
        enabled: true,
        defaultText: true,
        defaultFigure: true,
        defaultImage: false,
        imageSize: DEFAULT_IMAGE_SIZE,
        imageQuality: DEFAULT_IMAGE_QUALITY,
        sortOrder: 100,
        source: 'env',
        mock: false,
      })
    }
  }
  const napkinKey = (process.env.NAPKIN_API_KEY || '').trim()
  if (napkinKey) {
    providers.push({
      id: 'env-napkin',
      name: 'Napkin AI',
      type: 'napkin',
      baseUrl: normalizeBaseUrl('napkin', process.env.NAPKIN_BASE_URL || ''),
      model: 'napkin-v1',
      apiKey: napkinKey,
      capabilities: ['figure'],
      enabled: true,
      defaultText: false,
      defaultFigure: false,
      defaultImage: false,
      imageSize: DEFAULT_IMAGE_SIZE,
      imageQuality: DEFAULT_IMAGE_QUALITY,
      sortOrder: 110,
      source: 'env',
      mock: false,
    })
  }
  return providers
}

export function recordToResolvedProvider(record: AiProviderRecord): ResolvedAiProvider {
  const type = normalizeProviderType(record.type)
  return {
    id: String(record.id),
    recordId: record.id,
    name: (record.name || '').trim() || 'AI 供应商',
    type,
    baseUrl: normalizeBaseUrl(type, record.baseUrl || ''),
    model: (record.model || '').trim(),
    apiKey: decryptSecret(record.apiKeyEncrypted),
    capabilities: normalizeCapabilities(record.capabilities),
    enabled: record.enabled !== false,
    defaultText: Boolean(record.defaultText),
    defaultFigure: Boolean(record.defaultFigure),
    defaultImage: Boolean(record.defaultImage),
    imageSize: normalizeImageSize(record.imageSize),
    imageQuality: normalizeImageQuality(record.imageQuality),
    sortOrder: typeof record.sortOrder === 'number' ? record.sortOrder : 0,
    source: 'db',
    mock: false,
  }
}

export async function listProviderRecords(payload: Payload): Promise<AiProviderRecord[]> {
  try {
    const result = await payload.find({
      collection: PROVIDER_COLLECTION as never,
      sort: 'sortOrder',
      limit: 200,
      depth: 0,
      pagination: false,
      overrideAccess: true,
    })
    const docs = Array.isArray(result?.docs) ? (result.docs as unknown[]) : []
    return docs
      .map((doc) => doc as unknown as AiProviderRecord)
      .sort((a, b) => {
        const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
        if (orderDiff !== 0) return orderDiff
        return String(a.id).localeCompare(String(b.id))
      })
  } catch (error) {
    // 集合尚未创建/数据库未迁移时退回 env 配置，不阻塞 AI 功能
    return []
  }
}

export async function getAllResolvedProviders(payload: Payload): Promise<ResolvedAiProvider[]> {
  const records = await listProviderRecords(payload)
  if (records.length > 0) {
    return records.map(recordToResolvedProvider)
  }
  return getEnvProviders()
}

function defaultFlagFor(provider: ResolvedAiProvider, capability: AiCapability): boolean {
  if (capability === 'text') return provider.defaultText
  if (capability === 'figure') return provider.defaultFigure
  return provider.defaultImage
}

function capabilityLabel(capability: AiCapability): string {
  if (capability === 'text') return '文本'
  if (capability === 'figure') return '配图'
  return '生图'
}

function sortForCapability(providers: ResolvedAiProvider[], capability: AiCapability): ResolvedAiProvider[] {
  return providers
    .filter((provider) => provider.enabled && provider.capabilities.includes(capability))
    .sort((a, b) => {
      const aDefault = defaultFlagFor(a, capability)
      const bDefault = defaultFlagFor(b, capability)
      if (aDefault !== bDefault) return aDefault ? -1 : 1
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder
      return a.name.localeCompare(b.name)
    })
}

export async function listProvidersForCapability(
  payload: Payload,
  capability: AiCapability,
): Promise<ResolvedAiProvider[]> {
  const dbRecords = await listProviderRecords(payload)
  const dbProviders = dbRecords.map(recordToResolvedProvider)
  let candidates = sortForCapability(dbProviders, capability)
  if (candidates.length === 0) {
    candidates = sortForCapability(getEnvProviders(), capability)
  }
  return candidates
}

export async function resolveProviderForCapability(
  payload: Payload,
  capability: AiCapability,
  providerId?: string | null,
): Promise<ResolvedAiProvider> {
  const requestedId = typeof providerId === 'string' ? providerId.trim() : ''
  const dbRecords = await listProviderRecords(payload)
  const dbProviders = dbRecords.map(recordToResolvedProvider)
  const envProviders = getEnvProviders()
  const allProviders = [...dbProviders, ...envProviders]

  if (requestedId) {
    const matched = allProviders.find((provider) => provider.id === requestedId)
    if (!matched) {
      throw new AiProviderError('所选 AI 供应商不存在，请刷新页面后重试', 400, 'AI_PROVIDER_NOT_FOUND')
    }
    if (!matched.enabled) {
      throw new AiProviderError(`AI 供应商「${matched.name}」已停用`, 400, 'AI_PROVIDER_DISABLED')
    }
    if (!matched.capabilities.includes(capability)) {
      throw new AiProviderError(
        `AI 供应商「${matched.name}」不支持${capabilityLabel(capability)}能力`,
        400,
        'AI_PROVIDER_CAPABILITY_MISMATCH',
      )
    }
    return matched
  }

  let candidates = sortForCapability(dbProviders, capability)
  if (candidates.length === 0) {
    candidates = sortForCapability(envProviders, capability)
  }
  if (candidates.length === 0) {
    throw new AiProviderError(
      '未配置可用的 AI 供应商，请在后台「设置 → AI 供应商」中添加',
      503,
      'AI_PROVIDER_NOT_CONFIGURED',
    )
  }
  return candidates[0]
}

export function toPublicProvider(
  provider: ResolvedAiProvider,
  capability: AiCapability,
): PublicAiProvider {
  return {
    id: provider.id,
    name: provider.name,
    type: provider.type,
    model: provider.model,
    mock: provider.mock,
    isDefault: defaultFlagFor(provider, capability),
    capabilities: provider.capabilities,
    source: provider.source,
  }
}

export async function listPublicProviders(
  payload: Payload,
  capability: AiCapability,
): Promise<PublicAiProvider[]> {
  const providers = await listProvidersForCapability(payload, capability)
  return providers.map((provider) => toPublicProvider(provider, capability))
}

export interface ConnectionTestResult {
  ok: boolean
  message: string
  status?: number
  detail?: string
  models?: string[]
}

function extractModelIds(payload: unknown): string[] {
  if (!payload || typeof payload !== 'object') return []
  const record = payload as Record<string, unknown>
  const list = Array.isArray(record.data)
    ? record.data
    : Array.isArray(record.models)
      ? record.models
      : Array.isArray(record)
        ? record
        : []
  const ids: string[] = []
  for (const item of list) {
    if (typeof item === 'string') ids.push(item)
    else if (item && typeof item === 'object') {
      const id = (item as Record<string, unknown>).id
      if (typeof id === 'string') ids.push(id)
    }
  }
  return ids.slice(0, 50)
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 20_000,
): Promise<{ response?: Response; error?: 'timeout' | 'network' }> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { ...init, signal: controller.signal })
    return { response }
  } catch (error) {
    if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
      return { error: 'timeout' }
    }
    return { error: 'network' }
  } finally {
    clearTimeout(timer)
  }
}

function trimBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '')
}

/* ---------- 连接测试外呼前的 SSRF / 私网防护（FEAT-005 T-004 / AC-002） ---------- */

export type OutboundTargetRejection =
  | 'invalid'
  | 'protocol'
  | 'credentials'
  | 'private'
  | 'dns'
  | 'dns-timeout'

export interface OutboundTargetCheck {
  ok: boolean
  reason?: OutboundTargetRejection
}

const DNS_LOOKUP_TIMEOUT_MS = 3_000
const OLLAMA_ALLOWED_HOSTS = new Set(['127.0.0.1', 'localhost'])
const OLLAMA_PORT = '11434'

const blockedAddresses = (() => {
  const list = new net.BlockList()
  // IPv4：本网 / 私网 / 环回 / CGNAT / 链路本地（含云元数据 169.254.169.254）/ 保留与文档网段 / 组播
  list.addSubnet('0.0.0.0', 8, 'ipv4')
  list.addSubnet('10.0.0.0', 8, 'ipv4')
  list.addSubnet('100.64.0.0', 10, 'ipv4')
  list.addSubnet('127.0.0.0', 8, 'ipv4')
  list.addSubnet('169.254.0.0', 16, 'ipv4')
  list.addSubnet('172.16.0.0', 12, 'ipv4')
  list.addSubnet('192.0.0.0', 24, 'ipv4')
  list.addSubnet('192.0.2.0', 24, 'ipv4')
  list.addSubnet('192.88.99.0', 24, 'ipv4')
  list.addSubnet('192.168.0.0', 16, 'ipv4')
  list.addSubnet('198.18.0.0', 15, 'ipv4')
  list.addSubnet('198.51.100.0', 24, 'ipv4')
  list.addSubnet('203.0.113.0', 24, 'ipv4')
  list.addSubnet('224.0.0.0', 4, 'ipv4')
  list.addSubnet('240.0.0.0', 4, 'ipv4')
  // IPv6：未指定 / 环回 / 唯一本地 / 链路本地 / 组播 / 文档 / NAT64
  list.addAddress('::', 'ipv6')
  list.addAddress('::1', 'ipv6')
  list.addSubnet('fc00::', 7, 'ipv6')
  list.addSubnet('fe80::', 10, 'ipv6')
  list.addSubnet('ff00::', 8, 'ipv6')
  list.addSubnet('2001:db8::', 32, 'ipv6')
  list.addSubnet('64:ff9b::', 96, 'ipv6')
  return list
})()

function normalizeHostname(hostname: string): string {
  const lower = hostname.toLowerCase()
  if (lower.startsWith('[') && lower.endsWith(']')) return lower.slice(1, -1)
  return lower
}

function ipv4FromMappedIpv6(address: string): string | null {
  if (!address.startsWith('::ffff:')) return null
  const rest = address.slice('::ffff:'.length)
  if (net.isIP(rest) === 4) return rest
  const parts = rest.split(':')
  if (parts.length === 2 && parts.every((part) => /^[0-9a-f]{1,4}$/.test(part))) {
    const hi = parseInt(parts[0], 16)
    const lo = parseInt(parts[1], 16)
    return [hi >> 8, hi & 255, lo >> 8, lo & 255].join('.')
  }
  return null
}

function isBlockedIpAddress(address: string): boolean {
  const lower = address.toLowerCase()
  const mapped = ipv4FromMappedIpv6(lower)
  if (mapped) return blockedAddresses.check(mapped, 'ipv4')
  const version = net.isIP(lower)
  if (version === 4) return blockedAddresses.check(lower, 'ipv4')
  if (version === 6) return blockedAddresses.check(lower, 'ipv6')
  return true
}

function isAllowedLocalOllama(url: URL, hostname: string): boolean {
  return (
    (url.protocol === 'http:' || url.protocol === 'https:') &&
    OLLAMA_ALLOWED_HOSTS.has(hostname) &&
    url.port === OLLAMA_PORT
  )
}

async function lookupHostAddresses(hostname: string): Promise<string[] | 'dns-timeout' | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const result = await Promise.race([
      lookup(hostname, { all: true, verbatim: true }),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), DNS_LOOKUP_TIMEOUT_MS)
      }),
    ])
    if (result === null) return 'dns-timeout'
    return result.map((item) => item.address)
  } catch {
    return null
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/**
 * 连接测试外呼前的目标校验：仅允许 http/https，拒绝私网/环回/链路本地/元数据等地址；
 * 域名会先做 DNS 解析并检查全部解析结果；精确放行本地 Ollama（127.0.0.1/localhost:11434）。
 * 仅用于测试连接场景，不改变正常业务调用路径。
 */
export async function checkOutboundTarget(rawUrl: string): Promise<OutboundTargetCheck> {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return { ok: false, reason: 'invalid' }
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, reason: 'protocol' }
  }
  if (url.username || url.password) {
    return { ok: false, reason: 'credentials' }
  }
  const hostname = normalizeHostname(url.hostname)
  if (!hostname) return { ok: false, reason: 'invalid' }
  if (isAllowedLocalOllama(url, hostname)) return { ok: true }
  const version = net.isIP(hostname)
  if (version > 0) {
    return isBlockedIpAddress(hostname) ? { ok: false, reason: 'private' } : { ok: true }
  }
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
    return { ok: false, reason: 'private' }
  }
  const addresses = await lookupHostAddresses(hostname)
  if (addresses === null) return { ok: false, reason: 'dns' }
  if (addresses === 'dns-timeout') return { ok: false, reason: 'dns-timeout' }
  if (addresses.length === 0) return { ok: false, reason: 'dns' }
  if (addresses.some((address) => isBlockedIpAddress(address))) {
    return { ok: false, reason: 'private' }
  }
  return { ok: true }
}

export function outboundTargetRejectionMessage(reason: OutboundTargetRejection): string {
  switch (reason) {
    case 'protocol':
      return 'Base URL 仅支持 http/https 协议，无法执行连接测试'
    case 'credentials':
      return 'Base URL 不允许包含用户名或密码，无法执行连接测试'
    case 'private':
      return '出于安全考虑，连接测试不允许访问内网或本地地址（仅放行本地 Ollama 127.0.0.1/localhost 的 11434 端口）'
    case 'dns':
    case 'dns-timeout':
      return '无法解析 Base URL 的主机名，请检查地址是否正确'
    default:
      return 'Base URL 格式无效，请检查后重试'
  }
}

async function guardOutboundTarget(url: string): Promise<ConnectionTestResult | null> {
  const check = await checkOutboundTarget(url)
  if (check.ok) return null
  return { ok: false, message: outboundTargetRejectionMessage(check.reason || 'invalid') }
}

export async function testProviderConnection(
  provider: ResolvedAiProvider,
): Promise<ConnectionTestResult> {
  if (provider.mock) {
    return { ok: true, message: 'Mock 演示模式无需连接测试' }
  }
  if (provider.type === 'anthropic') {
    return {
      ok: false,
      message: 'Anthropic 适配器接口已预留，尚未实现连接测试',
    }
  }
  if (provider.type === 'napkin') {
    if (!provider.apiKey) {
      return { ok: false, message: '未配置 API Key，无法测试 Napkin 连接' }
    }
    const baseUrl = trimBaseUrl(provider.baseUrl || DEFAULT_NAPKIN_BASE_URL)
    const testId = crypto.randomUUID()
    const url = `${baseUrl}/v1/visual/${testId}/status`
    const blocked = await guardOutboundTarget(url)
    if (blocked) return blocked
    const { response, error } = await fetchWithTimeout(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${provider.apiKey}` },
    })
    if (error === 'timeout') return { ok: false, message: '连接测试超时，请检查服务器网络' }
    if (error || !response) return { ok: false, message: '无法连接 Napkin AI 服务，请检查 Base URL 与网络' }
    if (response.status === 404 || response.status === 200) {
      return { ok: true, status: response.status, message: '鉴权通过（Napkin 零成本 status 接口）' }
    }
    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        status: response.status,
        message: `鉴权失败（HTTP ${response.status}），请检查 API Key 是否有效`,
      }
    }
    return {
      ok: false,
      status: response.status,
      message: `Napkin AI 返回异常状态（HTTP ${response.status}）`,
    }
  }

  // OpenAI 兼容生图：仅使用零成本的 GET /models 验证，绝不调用会产生费用的生图接口
  if (provider.type === 'openai-images') {
    const baseUrl = trimBaseUrl(provider.baseUrl || DEFAULT_OPENAI_IMAGES_BASE_URL).replace(
      /\/images\/generations$/i,
      '',
    )
    if (!baseUrl) return { ok: false, message: '请填写 Base URL' }
    const authHeaders: Record<string, string> = provider.apiKey
      ? { Authorization: `Bearer ${provider.apiKey}` }
      : {}
    const modelsUrl = /\/models$/i.test(baseUrl) ? baseUrl : `${baseUrl}/models`
    const blocked = await guardOutboundTarget(modelsUrl)
    if (blocked) return blocked
    const modelsResult = await fetchWithTimeout(modelsUrl, { method: 'GET', headers: authHeaders })
    if (modelsResult.error === 'timeout') {
      return { ok: false, message: '连接测试超时，请检查服务器网络或 Base URL' }
    }
    if (modelsResult.error || !modelsResult.response) {
      return { ok: false, message: '无法连接生图服务，请检查 Base URL 与服务器网络' }
    }
    const modelsResponse = modelsResult.response
    if (modelsResponse.ok) {
      let models: string[] = []
      try {
        models = extractModelIds(await modelsResponse.json())
      } catch {
        models = []
      }
      const modelHint = provider.model
        ? models.length > 0
          ? models.includes(provider.model)
            ? `，模型 ${provider.model} 可用`
            : `，模型 ${provider.model}（服务返回 ${models.length} 个模型）`
          : `，模型 ${provider.model}`
        : ''
      return {
        ok: true,
        status: modelsResponse.status,
        message: `连接成功（零成本 /models 校验）${modelHint}`,
        models,
      }
    }
    if (modelsResponse.status === 401 || modelsResponse.status === 403) {
      return {
        ok: false,
        status: modelsResponse.status,
        message: `鉴权失败（HTTP ${modelsResponse.status}），请检查 API Key 是否有效`,
      }
    }
    if (modelsResponse.status === 404 || modelsResponse.status === 405) {
      return {
        ok: false,
        status: modelsResponse.status,
        message:
          '服务未提供 /models 接口，无法在不发起生图请求的情况下验证连接（为避免扣费，不会调用生图接口）',
      }
    }
    return {
      ok: false,
      status: modelsResponse.status,
      message: `生图服务返回错误（HTTP ${modelsResponse.status}）`,
    }
  }

  // OpenAI 兼容：优先 GET /models，失败时退回最小 chat/completions 请求
  const baseUrl = trimBaseUrl(provider.baseUrl)
  if (!baseUrl) return { ok: false, message: '请填写 Base URL' }
  const authHeaders: Record<string, string> = provider.apiKey
    ? { Authorization: `Bearer ${provider.apiKey}` }
    : {}
  const modelsUrl = /\/models$/i.test(baseUrl) ? baseUrl : `${baseUrl}/models`
  const blockedModels = await guardOutboundTarget(modelsUrl)
  if (blockedModels) return blockedModels
  const modelsResult = await fetchWithTimeout(modelsUrl, {
    method: 'GET',
    headers: authHeaders,
  })
  if (modelsResult.error === 'timeout') {
    return { ok: false, message: '连接测试超时，请检查服务器网络或 Base URL' }
  }
  if (modelsResult.error || !modelsResult.response) {
    return { ok: false, message: '无法连接 AI 服务，请检查 Base URL 与服务器网络' }
  }
  const modelsResponse = modelsResult.response
  if (modelsResponse.ok) {
    let models: string[] = []
    try {
      models = extractModelIds(await modelsResponse.json())
    } catch {
      models = []
    }
    const modelHint = provider.model
      ? models.length > 0
        ? models.includes(provider.model)
          ? `，模型 ${provider.model} 可用`
          : `，模型 ${provider.model}（服务返回 ${models.length} 个模型）`
        : `，模型 ${provider.model}`
      : ''
    return {
      ok: true,
      status: modelsResponse.status,
      message: `连接成功${modelHint}`,
      models,
    }
  }
  if (modelsResponse.status === 401 || modelsResponse.status === 403) {
    return {
      ok: false,
      status: modelsResponse.status,
      message: `鉴权失败（HTTP ${modelsResponse.status}），请检查 API Key 是否有效`,
    }
  }
  if (modelsResponse.status !== 404 && modelsResponse.status !== 405) {
    return {
      ok: false,
      status: modelsResponse.status,
      message: `AI 服务返回错误（HTTP ${modelsResponse.status}）`,
    }
  }

  // 部分厂商不提供 /models，退回最小 chat/completions 请求
  const chatUrl = /\/chat\/completions$/i.test(baseUrl) ? baseUrl : `${baseUrl}/chat/completions`
  const model = provider.model || 'gpt-4o-mini'
  const blockedChat = await guardOutboundTarget(chatUrl)
  if (blockedChat) return blockedChat
  const chatResult = await fetchWithTimeout(chatUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: 'ping' }],
      max_tokens: 1,
      stream: false,
    }),
  })
  if (chatResult.error === 'timeout') {
    return { ok: false, message: '连接测试超时，请检查服务器网络或 Base URL' }
  }
  if (chatResult.error || !chatResult.response) {
    return { ok: false, message: '无法连接 AI 服务，请检查 Base URL 与服务器网络' }
  }
  const chatResponse = chatResult.response
  if (chatResponse.ok) {
    return {
      ok: true,
      status: chatResponse.status,
      message: `连接成功（最小请求，模型 ${model}）`,
    }
  }
  if (chatResponse.status === 401 || chatResponse.status === 403) {
    return {
      ok: false,
      status: chatResponse.status,
      message: `鉴权失败（HTTP ${chatResponse.status}），请检查 API Key 是否有效`,
    }
  }
  return {
    ok: false,
    status: chatResponse.status,
    message: `AI 服务返回错误（HTTP ${chatResponse.status}）`,
  }
}

export function providerFromInput(input: {
  id?: string | number
  name?: string
  type?: unknown
  baseUrl?: string
  model?: string
  apiKey?: string
  capabilities?: unknown
  defaultImage?: boolean
  imageSize?: string
  imageQuality?: string
}): ResolvedAiProvider {
  const type = normalizeProviderType(input.type)
  return {
    id: input.id !== undefined ? String(input.id) : 'test-provider',
    recordId: input.id,
    name: (input.name || '').trim() || '测试供应商',
    type,
    baseUrl: normalizeBaseUrl(type, input.baseUrl || ''),
    model: (input.model || '').trim(),
    apiKey: (input.apiKey || '').trim(),
    capabilities: normalizeCapabilities(input.capabilities ?? ['text', 'figure']),
    enabled: true,
    defaultText: false,
    defaultFigure: false,
    defaultImage: Boolean(input.defaultImage),
    imageSize: normalizeImageSize(input.imageSize),
    imageQuality: normalizeImageQuality(input.imageQuality),
    sortOrder: 0,
    source: 'db',
    mock: false,
  }
}


/**
 * 将 env 中的 DeepSeek / Napkin 配置同步为供应商记录（用于迁移或修复已有记录缺失密钥的情况）。
 * 只填充缺失密钥/缺失记录，不覆盖用户已保存的默认开关与排序。
 */
export async function syncAiProvidersFromEnv(payload: Payload): Promise<void> {
  const existing = await listProviderRecords(payload)
  const envProviders = getEnvProviders().filter((provider) => provider.source !== 'mock')
  for (const provider of envProviders) {
    try {
      const matched = existing.find(
        (record) => record.name === provider.name && normalizeProviderType(record.type) === provider.type,
      )
      if (!matched) {
        await payload.create({
          collection: PROVIDER_COLLECTION as never,
          data: {
            name: provider.name,
            type: provider.type,
            baseUrl: provider.baseUrl,
            model: provider.model,
            apiKeyInput: provider.apiKey,
            capabilities: provider.capabilities,
            enabled: true,
            defaultText: provider.defaultText,
            defaultFigure: provider.defaultFigure,
            sortOrder: provider.sortOrder,
          } as never,
          overrideAccess: true,
          context: { skipProviderDefaultSync: true },
        })
        continue
      }
      const resolved = recordToResolvedProvider(matched)
      if (!resolved.apiKey && provider.apiKey) {
        await payload.update({
          collection: PROVIDER_COLLECTION as never,
          id: matched.id,
          data: {
            apiKeyInput: provider.apiKey,
            baseUrl: resolved.baseUrl || provider.baseUrl,
            model: resolved.model || provider.model,
            capabilities:
              resolved.capabilities.length > 0 ? resolved.capabilities : provider.capabilities,
          } as never,
          overrideAccess: true,
          context: { skipProviderDefaultSync: true },
        })
      }
    } catch (error) {
      payload.logger?.error?.({ err: error, msg: '同步 AI 供应商 env 配置失败' })
    }
  }
}

/**
 * 首次启动时把 env 中已有 DeepSeek / Napkin 配置迁移为供应商记录；
 * 仅在集合为空时初始化，后续以数据库记录为准，env 仍作为兜底保留。
 */
export async function ensureAiProvidersFromEnv(payload: Payload): Promise<void> {
  const existing = await listProviderRecords(payload)
  if (existing.length > 0) return
  const envProviders = getEnvProviders().filter((provider) => provider.source !== 'mock')
  if (envProviders.length === 0) return
  for (const provider of envProviders) {
    try {
      // 通过 apiKeyInput 明文入口写入，由 beforeChange 钩子统一加密并只保留后 4 位掩码
      await payload.create({
        collection: PROVIDER_COLLECTION as never,
        data: {
          name: provider.name,
          type: provider.type,
          baseUrl: provider.baseUrl,
          model: provider.model,
          apiKeyInput: provider.apiKey,
          capabilities: provider.capabilities,
          enabled: true,
          defaultText: provider.defaultText,
          defaultFigure: provider.defaultFigure,
          sortOrder: provider.sortOrder,
        } as never,
        overrideAccess: true,
        context: { skipProviderDefaultSync: true },
      })
    } catch (error) {
      payload.logger?.error?.({ err: error, msg: '初始化 AI 供应商记录失败' })
    }
  }
}
