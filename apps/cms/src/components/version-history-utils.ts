import { extractLexicalArticle, normalizeTagList } from '../lib/content-text'

/**
 * 编辑页版本历史（FEAT-005 T-007 / AC-004）共享纯函数与 REST 访问 helper。
 *
 * 事实核实（本地 Payload 3.93 源码，2026-12-31）：
 * - `GET /api/{slug}/versions?where[parent][equals]=<id>&sort=-updatedAt&limit=20&depth=0`
 *   （`payload/dist/collections/endpoints/index.js:48-79`，`findVersionsHandler`）→
 *   `{ docs: [{ id, parent, version: { ...字段, _status }, createdAt, updatedAt, latest }], totalDocs, ... }`；
 *   权限走 `access.readVersions`（未显式定义时回落 `req.user`，`executeAccess`）→ 登录管理员可读；
 * - `GET /api/{slug}/versions/:versionId?depth=0`（`findVersionByIDHandler`）→ 单版本文档 `{ id, parent, version, ... }`；
 * - `POST /api/{slug}/versions/:versionId?draft=false&depth=0`（`restoreVersionHandler`）→
 *   返回恢复后的文档（含 `message`）；`restoreVersion` 会**保存为新版本**（历史不丢），`draft=false`
 *   时文档状态以该版本快照 `_status` 为准；`draft=true` 仅恢复为草稿（不落主文档）；
 * - 排序说明：`restoreVersion` 保存新版本时 `createdAt` 取快照文档的 `createdAt`（`versions/saveVersion.js`：
 *   `createdAt: operation === 'restoreVersion' ? versionData.createdAt : now`），按 `-createdAt` 排序会令恢复生成的
 *   版本落到较旧位置；因此列表统一按 `-updatedAt` 排序（版本保存时间可靠），客户端再做稳定排序。
 */

export type VersionHistoryCollection = 'posts' | 'products' | (string & {})

export interface VersionRecord {
  id: string
  parent?: string
  snapshot: Record<string, unknown>
  createdAt: string
  updatedAt: string
  latest: boolean
}

export interface VersionFieldDef {
  key: string
  label: string
  format?: (value: unknown) => string
}

export interface BodySnapshot {
  label: string
  hint: string
  text: string
  empty: boolean
  emptyText: string
}

/** `versions.maxPerDoc: 20`（Posts.ts / Products.ts），与原型提示一致 */
export const VERSION_HISTORY_LIMIT = 20
/** 恢复成功并 reload 后展示的一次性提示（sessionStorage） */
export const RESTORE_NOTICE_KEY = 'version-history:restore-notice'

let versionRestorePending = false

/**
 * 恢复版本进行中标记：沉浸写作自动保存/快捷键在恢复请求期间暂停，
 * 避免未保存的旧编辑内容在恢复落库后又被自动保存覆盖（T-008 再补通用离开拦截）。
 */
export function beginVersionRestore(): void {
  versionRestorePending = true
}

export function endVersionRestore(): void {
  versionRestorePending = false
}

export function isVersionRestorePending(): boolean {
  return versionRestorePending
}

export class VersionRequestError extends Error {
  userMessage: string
  status?: number

  constructor(userMessage: string, status?: number) {
    super(userMessage)
    this.name = 'VersionRequestError'
    this.userMessage = userMessage
    this.status = status
  }
}

async function readJsonSafe(response: Response): Promise<unknown> {
  try {
    const text = await response.text()
    if (!text) return null
    return JSON.parse(text) as unknown
  } catch {
    return null
  }
}

function apiUrl(apiRoute: string, path: string): string {
  const base = (apiRoute || '/api').replace(/\/+$/, '')
  return `${base}${path}`
}

function listErrorMessage(status: number): string {
  if (status === 401 || status === 403) {
    return '无权查看版本历史（登录状态可能已失效），请重新登录后重试'
  }
  if (status === 404) return '文档不存在或版本历史不可用（HTTP 404）'
  return `版本列表加载失败（HTTP ${status}），请稍后重试`
}

function snapshotErrorMessage(status: number): string {
  if (status === 401 || status === 403) {
    return '无权读取版本快照（登录状态可能已失效），请重新登录后重试'
  }
  if (status === 404) return '版本快照不存在或已被清理（HTTP 404）'
  return `版本快照加载失败（HTTP ${status}），请稍后重试`
}

function restoreErrorMessage(status: number): string {
  if (status === 401 || status === 403) {
    return '无权恢复版本（登录状态可能已失效），请重新登录后重试'
  }
  if (status === 404) return '版本或文档不存在，可能已被删除（HTTP 404）'
  if (status === 400 || status === 422) {
    return `恢复失败：该版本快照未通过服务端校验（HTTP ${status}）`
  }
  return `恢复失败（HTTP ${status}），请稍后重试`
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }
  return null
}

function toIsoString(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function compareVersionsDesc(a: VersionRecord, b: VersionRecord): number {
  const aTime = new Date(a.updatedAt || a.createdAt || 0).getTime()
  const bTime = new Date(b.updatedAt || b.createdAt || 0).getTime()
  if (Number.isFinite(aTime) && Number.isFinite(bTime) && aTime !== bTime) return bTime - aTime
  const aCreated = new Date(a.createdAt || 0).getTime()
  const bCreated = new Date(b.createdAt || 0).getTime()
  if (Number.isFinite(aCreated) && Number.isFinite(bCreated) && aCreated !== bCreated) {
    return bCreated - aCreated
  }
  const aNum = Number(a.id)
  const bNum = Number(b.id)
  if (Number.isFinite(aNum) && Number.isFinite(bNum) && aNum !== bNum) return bNum - aNum
  return String(b.id).localeCompare(String(a.id))
}

function normalizeVersionDoc(raw: unknown): VersionRecord | null {
  const record = asRecord(raw)
  if (!record) return null
  // 发布单个语言时产生的 snapshot 版本不进入版本列表（与 Payload 原生 Versions 视图一致）
  if (record.snapshot === true) return null
  const id = record.id
  if (typeof id !== 'string' && typeof id !== 'number') return null
  const snapshot = asRecord(record.version) ?? {}
  const parent =
    typeof record.parent === 'string' || typeof record.parent === 'number'
      ? String(record.parent)
      : undefined
  return {
    id: String(id),
    parent,
    snapshot,
    createdAt: toIsoString(record.createdAt),
    updatedAt: toIsoString(record.updatedAt),
    latest: record.latest === true,
  }
}

export interface VersionListResult {
  versions: VersionRecord[]
  totalDocs: number
}

export async function fetchVersionList(
  collectionSlug: string,
  docId: string,
  apiRoute: string,
  signal?: AbortSignal,
): Promise<VersionListResult> {
  const query = `where[parent][equals]=${encodeURIComponent(docId)}&sort=-updatedAt&limit=${VERSION_HISTORY_LIMIT}&depth=0`
  const response = await fetch(apiUrl(apiRoute, `/${collectionSlug}/versions?${query}`), {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal,
  })
  const body = await readJsonSafe(response)
  if (!response.ok) {
    throw new VersionRequestError(listErrorMessage(response.status), response.status)
  }
  const record = asRecord(body)
  const docs = Array.isArray(record?.docs) ? (record?.docs as unknown[]) : []
  const versions = docs
    .map(normalizeVersionDoc)
    .filter((item): item is VersionRecord => item !== null)
    .sort(compareVersionsDesc)
  const rawTotal = Number(record?.totalDocs)
  const totalDocs = Number.isFinite(rawTotal) && rawTotal > 0 ? rawTotal : versions.length
  return { versions, totalDocs }
}

export async function fetchVersionSnapshot(
  collectionSlug: string,
  versionId: string,
  apiRoute: string,
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  const response = await fetch(
    apiUrl(apiRoute, `/${collectionSlug}/versions/${encodeURIComponent(versionId)}?depth=0`),
    {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      signal,
    },
  )
  const body = await readJsonSafe(response)
  if (!response.ok) {
    throw new VersionRequestError(snapshotErrorMessage(response.status), response.status)
  }
  const record = asRecord(body)
  const snapshot = asRecord(record?.version)
  if (!snapshot) {
    throw new VersionRequestError('版本快照响应格式无效，请稍后重试', response.status)
  }
  return snapshot
}

export async function requestRestoreVersion(
  collectionSlug: string,
  versionId: string,
  apiRoute: string,
): Promise<void> {
  let response: Response
  try {
    response = await fetch(
      apiUrl(
        apiRoute,
        `/${collectionSlug}/versions/${encodeURIComponent(versionId)}?draft=false&depth=0`,
      ),
      {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      },
    )
  } catch {
    throw new VersionRequestError('恢复失败：网络异常，请检查网络连接后重试')
  }
  if (!response.ok) {
    await readJsonSafe(response)
    throw new VersionRequestError(restoreErrorMessage(response.status), response.status)
  }
  await readJsonSafe(response)
}

/** 本地时间格式 YYYY-MM-DD HH:mm（稳定可读，避免 Intl 分隔符差异） */
export function formatVersionTime(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '时间未知'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const pad = (input: number) => String(input).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function formatDateTimeValue(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return ''
  return formatVersionTime(value)
}

export function formatStatusLabel(value: unknown): string {
  if (value === 'published') return '已发布'
  if (value === 'draft') return '草稿'
  if (typeof value === 'string' && value.trim()) return value.trim()
  return ''
}

export function statusTone(value: unknown): 'published' | 'draft' {
  return value === 'published' ? 'published' : 'draft'
}

export function formatTagsValue(value: unknown): string {
  return normalizeTagList(value).join('、')
}

function displayPrimitive(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return ''
}

/** 通用值展示：标量原样；数组以「、」连接；对象优先取 text/url/name/title/label/value */
export function formatDisplayValue(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value)) {
    return value
      .map((item) => formatDisplayValue(item))
      .map((item) => item.trim())
      .filter(Boolean)
      .join('、')
  }
  if (typeof value === 'object') {
    const record = asRecord(value)
    if (!record) return ''
    for (const key of ['text', 'url', 'name', 'title', 'label', 'value']) {
      const candidate = record[key]
      if (typeof candidate === 'string' && candidate.trim()) return candidate
    }
    try {
      return JSON.stringify(record)
    } catch {
      return ''
    }
  }
  return displayPrimitive(value)
}

export function formatFeaturesValue(value: unknown): string {
  if (!Array.isArray(value)) return formatDisplayValue(value)
  return value
    .map((item) => {
      const record = asRecord(item)
      if (record) return formatDisplayValue(record.text ?? record)
      return formatDisplayValue(item)
    })
    .map((item) => item.trim())
    .filter(Boolean)
    .join('；')
}

export function formatScreenshotsValue(value: unknown): string {
  if (!Array.isArray(value)) return formatDisplayValue(value)
  return value
    .map((item) => {
      const record = asRecord(item)
      if (record) {
        const url = formatDisplayValue(record.url)
        const alt = formatDisplayValue(record.alt)
        if (url && alt) return `${url}（${alt}）`
        return url || alt
      }
      return formatDisplayValue(item)
    })
    .map((item) => item.trim())
    .filter(Boolean)
    .join('；')
}

const POST_FIELDS: VersionFieldDef[] = [
  { key: 'title', label: '标题' },
  { key: 'slug', label: 'Slug' },
  { key: 'excerpt', label: '摘要' },
  {
    key: 'contentFormat',
    label: '正文格式',
    format: (value) => (value === 'markdown' ? 'Markdown' : value === 'lexical' ? 'Lexical 富文本' : ''),
  },
  { key: '_status', label: '状态', format: formatStatusLabel },
  { key: 'publishedAt', label: '发布时间', format: formatDateTimeValue },
  { key: 'tags', label: '标签', format: formatTagsValue },
  { key: 'coverUrl', label: '封面图 URL' },
  { key: 'seo.metaTitle', label: 'SEO 标题' },
  { key: 'seo.metaDescription', label: 'SEO 描述' },
]

// FEAT-006 T-001（AC-001、AC-003 后台部分）：products 集合改为「作品」口径（字段标签同步），
// 并增补 linkUrl（作品链接）/ sortOrder（排序）两行，使版本差异/恢复可见新字段（行为不变）。
const PRODUCT_FIELDS: VersionFieldDef[] = [
  { key: 'name', label: '作品名称' },
  { key: 'slug', label: 'Slug' },
  { key: 'summary', label: '摘要' },
  { key: 'linkUrl', label: '作品链接' },
  { key: 'sortOrder', label: '排序' },
  { key: '_status', label: '状态', format: formatStatusLabel },
  { key: 'publishedAt', label: '发布时间', format: formatDateTimeValue },
  { key: 'tags', label: '标签', format: formatTagsValue },
  { key: 'coverUrl', label: '封面图 URL' },
  { key: 'downloadUrl', label: '下载链接 URL' },
  { key: 'downloadLabel', label: '下载按钮文案' },
  { key: 'features', label: '核心功能', format: formatFeaturesValue },
  { key: 'screenshots', label: '作品截图', format: formatScreenshotsValue },
  { key: 'videoUrl', label: '演示视频 URL' },
]

export function getVersionFieldDefs(collectionSlug: string): VersionFieldDef[] {
  return collectionSlug === 'products' ? PRODUCT_FIELDS : POST_FIELDS
}

export function getPathValue(source: unknown, path: string): unknown {
  const segments = path.split('.')
  let current: unknown = source
  for (const segment of segments) {
    const record = asRecord(current)
    if (!record) return undefined
    current = record[segment]
  }
  return current
}

export function formatFieldValue(def: VersionFieldDef, value: unknown): string {
  const formatted = def.format ? def.format(value) : formatDisplayValue(value)
  return typeof formatted === 'string' ? formatted : String(formatted ?? '')
}

/** 比较用归一化：去首尾空白、折叠连续空白 */
export function normalizeForCompare(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

export function getDocTitle(collectionSlug: string, data: unknown): string {
  const record = asRecord(data)
  if (!record) return ''
  if (collectionSlug === 'products') {
    return formatDisplayValue(record.name).trim()
  }
  return formatDisplayValue(record.title).trim()
}

export function getVersionTitle(collectionSlug: string, snapshot: unknown): string {
  const title = getDocTitle(collectionSlug, snapshot)
  return title || '（未填写标题）'
}

export function getVersionSlug(snapshot: unknown): string {
  const record = asRecord(snapshot)
  return record ? formatDisplayValue(record.slug).trim() : ''
}

export function getCollectionLabel(collectionSlug: string): string {
  if (collectionSlug === 'posts') return '文章'
  if (collectionSlug === 'products') return '作品'
  return '文档'
}

export function formatVersionIndex(total: number, index: number): string {
  const safeTotal = Math.max(total, 1)
  return `v${Math.max(safeTotal - index, 1)}`
}

export function buildBodySnapshot(collectionSlug: string, snapshot: unknown): BodySnapshot {
  const record = asRecord(snapshot) ?? {}
  if (collectionSlug === 'products') {
    const text = extractLexicalArticle(record.description).text.trim()
    if (text) {
      return {
        label: '详细介绍（Lexical 纯文本摘要）',
        hint: '为避免大段富文本渲染，按该版本纯文本摘要只读展示',
        text,
        empty: false,
        emptyText: '',
      }
    }
    return {
      label: '详细介绍',
      hint: '',
      text: '',
      empty: true,
      emptyText: '该版本没有详细介绍内容。',
    }
  }

  const markdown =
    typeof record.contentMarkdown === 'string' ? record.contentMarkdown.trim() : ''
  if (markdown) {
    return {
      label: 'Markdown 正文原文',
      hint: '按该版本保存的 Markdown 原文只读展示',
      text: record.contentMarkdown as string,
      empty: false,
      emptyText: '',
    }
  }
  const lexicalText = extractLexicalArticle(record.content).text.trim()
  if (lexicalText) {
    return {
      label: 'Lexical 富文本（纯文本摘要）',
      hint: '为避免大段富文本渲染，按该版本纯文本摘要只读展示',
      text: lexicalText,
      empty: false,
      emptyText: '',
    }
  }
  return {
    label: '正文',
    hint: '',
    text: '',
    empty: true,
    emptyText: '该版本没有正文内容。',
  }
}
