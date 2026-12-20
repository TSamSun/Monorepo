'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

interface ImportMarkdownDialogProps {
  hasExistingContent: boolean
  onClose: () => void
  onImport: (importedMarkdown: string, mode: 'replace' | 'append') => void
}

interface MdFileItem {
  path: string
  content: string
}

interface ImageFileItem {
  path: string
  file: File
}

interface ZipFileItem {
  path: string
  file: File
}

interface ImportResult {
  markdown: string
  files: number
  imagesUploaded: number
  imagesSkipped: number
  imagesUnchanged: number
  unmatchedPaths: string[]
  warnings: string[]
}

interface FsEntry {
  isFile: boolean
  isDirectory: boolean
  fullPath: string
  file?: (success: (file: File) => void, error: (err: unknown) => void) => void
  createReader?: () => {
    readEntries: (success: (entries: FsEntry[]) => void, error: (err: unknown) => void) => void
  }
}

const MD_EXTENSIONS = ['.md', '.markdown']
const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif']

function hasExtension(name: string, extensions: string[]): boolean {
  const lower = name.toLowerCase()
  return extensions.some((ext) => lower.endsWith(ext))
}

function isMarkdownFile(name: string): boolean {
  return hasExtension(name, MD_EXTENSIONS)
}

function isImageFile(name: string): boolean {
  return hasExtension(name, IMAGE_EXTENSIONS)
}

function isZipFile(name: string): boolean {
  return name.toLowerCase().endsWith('.zip')
}

function normalizeClientPath(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^\/+/, '')
}

async function collectEntries(entries: FsEntry[], output: Array<{ file: File; path: string }>): Promise<void> {
  for (const entry of entries) {
    if (entry.isFile && typeof entry.file === 'function') {
      try {
        const file = await new Promise<File>((resolve, reject) => {
          entry.file?.(
            (value) => resolve(value),
            (error) => reject(error),
          )
        })
        output.push({ file, path: normalizeClientPath(entry.fullPath || file.name) })
      } catch {
        // 忽略无法读取的拖拽文件
      }
      continue
    }
    if (entry.isDirectory && typeof entry.createReader === 'function') {
      const reader = entry.createReader()
      try {
        while (true) {
          const batch = await new Promise<FsEntry[]>((resolve, reject) => {
            reader.readEntries(
              (value) => resolve(value),
              (error) => reject(error),
            )
          })
          if (!batch.length) break
          await collectEntries(batch, output)
        }
      } catch {
        // 忽略目录读取失败
      }
    }
  }
}

export const ImportMarkdownDialog: React.FC<ImportMarkdownDialogProps> = ({
  hasExistingContent,
  onClose,
  onImport,
}) => {
  const [mdFiles, setMdFiles] = useState<MdFileItem[]>([])
  const [imageFiles, setImageFiles] = useState<ImageFileItem[]>([])
  const [zipFiles, setZipFiles] = useState<ZipFileItem[]>([])
  const [mode, setMode] = useState<'replace' | 'append' | null>(hasExistingContent ? null : 'replace')
  const [busy, setBusy] = useState(false)
  const [reading, setReading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)

  const mdInputRef = useRef<HTMLInputElement | null>(null)
  const folderInputRef = useRef<HTMLInputElement | null>(null)
  const zipInputRef = useRef<HTMLInputElement | null>(null)

  const resetInput = (input: HTMLInputElement | null) => {
    if (input) input.value = ''
  }

  const addIncoming = useCallback(async (incoming: Array<{ file: File; path: string }>) => {
    if (!incoming.length) return
    setReading(true)
    setError(null)
    try {
      const mdAdds: MdFileItem[] = []
      const imageAdds: ImageFileItem[] = []
      const zipAdds: ZipFileItem[] = []
      const readErrors: string[] = []
      for (const item of incoming) {
        const cleanPath = normalizeClientPath(item.path || item.file.name)
        if (!cleanPath) continue
        if (isMarkdownFile(cleanPath)) {
          if (item.file.size > 5 * 1024 * 1024) {
            readErrors.push(
              `Markdown 文件超过 5MB 限制：${cleanPath}（${(item.file.size / 1024 / 1024).toFixed(1)}MB）`,
            )
            continue
          }
          try {
            const content = await item.file.text()
            mdAdds.push({ path: cleanPath, content })
          } catch (readError) {
            const reason = readError instanceof Error ? readError.message : '读取失败'
            readErrors.push(`无法读取 Markdown 文件：${cleanPath}（${reason}）`)
          }
          continue
        }
        if (isZipFile(cleanPath)) {
          zipAdds.push({ path: cleanPath, file: item.file })
          continue
        }
        if (isImageFile(cleanPath)) {
          imageAdds.push({ path: cleanPath, file: item.file })
        }
      }
      if (readErrors.length) setError(readErrors.join('；'))
      if (mdAdds.length) {
        setMdFiles((prev) => {
          const map = new Map(prev.map((item) => [item.path, item]))
          for (const item of mdAdds) map.set(item.path, item)
          return Array.from(map.values())
        })
      }
      if (imageAdds.length) {
        setImageFiles((prev) => {
          const map = new Map(prev.map((item) => [item.path, item]))
          for (const item of imageAdds) map.set(item.path, item)
          return Array.from(map.values())
        })
      }
      if (zipAdds.length) {
        setZipFiles((prev) => {
          const map = new Map(prev.map((item) => [item.path, item]))
          for (const item of zipAdds) map.set(item.path, item)
          return Array.from(map.values())
        })
      }
    } finally {
      setReading(false)
    }
  }, [])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || busy) return
      event.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [busy, onClose])

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragOver(false)
    if (busy || result) return
    const dataTransfer = event.dataTransfer
    const items = dataTransfer?.items ? Array.from(dataTransfer.items) : []
    const fsEntries: FsEntry[] = []
    for (const item of items) {
      try {
        const getter = (item as unknown as { webkitGetAsEntry?: () => FsEntry | null }).webkitGetAsEntry
        const entry = typeof getter === 'function' ? getter.call(item) : null
        if (entry) fsEntries.push(entry)
      } catch {
        // 回退到普通文件列表
      }
    }
    if (fsEntries.length) {
      const collected: Array<{ file: File; path: string }> = []
      await collectEntries(fsEntries, collected)
      if (collected.length) {
        await addIncoming(collected)
        return
      }
    }
    const files = Array.from(dataTransfer?.files || []).map((file) => ({
      file,
      path: file.name,
    }))
    await addIncoming(files)
  }

  const totalSelected = mdFiles.length + imageFiles.length + zipFiles.length
  const canSubmit =
    !busy &&
    !reading &&
    (mdFiles.length > 0 || zipFiles.length > 0) &&
    (!hasExistingContent || mode !== null)

  const handleSubmit = async () => {
    if (!canSubmit) {
      if (mdFiles.length === 0 && zipFiles.length === 0) {
        setError('请选择 Markdown 文件、包含 Markdown 的文件夹或 ZIP')
      } else if (hasExistingContent && mode === null) {
        setError('当前文章已有正文，请先选择「替换」或「追加」')
      }
      return
    }
    setBusy(true)
    setError(null)
    try {
      const form = new FormData()
      const manifest: {
        markdownFiles: Array<{ path: string; content: string }>
        images: Array<{ path: string; field: string }>
        zips: Array<{ path: string; field: string }>
      } = { markdownFiles: mdFiles, images: [], zips: [] }
      let index = 0
      for (const item of imageFiles) {
        const field = `img_${index}`
        index += 1
        manifest.images.push({ path: item.path, field })
        form.append(field, item.file, item.file.name)
      }
      for (const item of zipFiles) {
        const field = `zip_${index}`
        index += 1
        manifest.zips.push({ path: item.path, field })
        form.append(field, item.file, item.file.name)
      }
      form.append('manifest', JSON.stringify(manifest))
      const response = await fetch('/api/media-tools/import-markdown', {
        method: 'POST',
        body: form,
        credentials: 'same-origin',
      })
      let data: unknown = null
      let parseFailed = false
      try {
        data = await response.json()
      } catch {
        parseFailed = true
        data = null
      }
      if (!response.ok) {
        const record = data as { error?: string; code?: string; requestId?: string } | null
        const statusText = `HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''}`
        let message =
          typeof record?.error === 'string' && record.error.trim()
            ? record.error
            : parseFailed
              ? `导入失败（${statusText}）：服务端返回了非 JSON 响应，请查看服务端日志`
              : `导入失败（${statusText}）`
        if (record?.code && !message.includes(record.code)) {
          message = `${message}（${record.code}）`
        }
        if (record?.requestId && !message.includes(record.requestId)) {
          message = `${message} · 请求 ID：${record.requestId}`
        }
        throw new Error(message)
      }
      const summary = data as ImportResult
      if (!summary || typeof summary.markdown !== 'string') {
        throw new Error('导入响应格式无效：服务端未返回 Markdown 内容')
      }
      setResult(summary)
      onImport(summary.markdown, hasExistingContent && mode === 'append' ? 'append' : 'replace')
    } catch (submitError) {
      if (submitError instanceof TypeError) {
        setError(`导入请求失败：${submitError.message || '网络错误或服务不可用'}`)
      } else {
        setError(
          submitError instanceof Error
            ? submitError.message
            : `导入失败：${String(submitError)}`,
        )
      }
    } finally {
      setBusy(false)
    }
  }

  const clearSelection = () => {
    if (busy) return
    setMdFiles([])
    setImageFiles([])
    setZipFiles([])
    setError(null)
  }

  const dialog = (
    <div
      className="markdown-import-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="导入 Markdown"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose()
      }}
    >
      <div className="markdown-import-dialog">
        <div className="markdown-import-head">
          <div>
            <h2>{result ? '导入完成' : '导入 Markdown'}</h2>
            <p>
              {result
                ? '已写入编辑器，正文会自动保存为草稿。'
                : '支持 .md / .markdown、多文件、整个文件夹或 ZIP（含图片），可拖拽上传。'}
            </p>
          </div>
          <button
            type="button"
            className="markdown-import-close"
            aria-label="关闭导入弹窗"
            onClick={onClose}
            disabled={busy}
          >
            ×
          </button>
        </div>

        {result ? (
          <div className="markdown-import-result">
            <div className="markdown-import-stats">
              <div className="markdown-import-stat">
                <strong>{result.files}</strong>
                <span>Markdown 文件</span>
              </div>
              <div className="markdown-import-stat is-success">
                <strong>{result.imagesUploaded}</strong>
                <span>成功图片</span>
              </div>
              <div className="markdown-import-stat">
                <strong>{result.imagesSkipped}</strong>
                <span>跳过图片</span>
              </div>
            </div>
            {result.imagesUnchanged > 0 && (
              <p className="markdown-import-note">
                跳过图片中有 {result.imagesUnchanged} 张已是本站 / COS 图片，保持不变。
              </p>
            )}
            {result.unmatchedPaths.length > 0 && (
              <div className="markdown-import-block is-warning">
                <h3>未匹配的本地图片路径</h3>
                <p>这些引用未在所选文件夹 / ZIP 中找到，已保留原引用或占位，请手动处理：</p>
                <ul>
                  {result.unmatchedPaths.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
            {result.warnings.length > 0 && (
              <div className="markdown-import-block is-warning">
                <h3>解析警告</h3>
                <ul>
                  {result.warnings.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
            {result.unmatchedPaths.length === 0 && result.warnings.length === 0 && (
              <div className="markdown-import-block is-success">
                <p>所有图片和 Markdown 文件均已处理完成，没有警告。</p>
              </div>
            )}
            <div className="markdown-import-actions">
              <button type="button" className="markdown-import-btn is-primary" onClick={onClose}>
                完成
              </button>
            </div>
          </div>
        ) : (
          <>
            <div
              className={`markdown-import-dropzone ${dragOver ? 'is-dragover' : ''}`}
              onDragOver={(event) => {
                event.preventDefault()
                if (!busy) setDragOver(true)
              }}
              onDragLeave={(event) => {
                event.preventDefault()
                setDragOver(false)
              }}
              onDrop={(event) => void handleDrop(event)}
              onClick={() => {
                if (!busy) mdInputRef.current?.click()
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  if (!busy) mdInputRef.current?.click()
                }
              }}
            >
              <div className="markdown-import-dropzone-icon" aria-hidden="true">
                ↓
              </div>
              <strong>拖拽文件或文件夹到这里</strong>
              <span>或点击选择 .md / .markdown 文件</span>
            </div>

            <div className="markdown-import-pickers">
              <button
                type="button"
                className="markdown-import-btn"
                onClick={() => mdInputRef.current?.click()}
                disabled={busy}
              >
                选择 Markdown 文件
              </button>
              <button
                type="button"
                className="markdown-import-btn"
                onClick={() => folderInputRef.current?.click()}
                disabled={busy}
              >
                选择整个文件夹
              </button>
              <button
                type="button"
                className="markdown-import-btn"
                onClick={() => zipInputRef.current?.click()}
                disabled={busy}
              >
                选择 ZIP
              </button>
            </div>

            <input
              ref={mdInputRef}
              className="markdown-import-file-input"
              type="file"
              accept=".md,.markdown,text/markdown"
              multiple
              onChange={(event) => {
                const files = Array.from(event.target.files || [])
                resetInput(event.target)
                void addIncoming(files.map((file) => ({ file, path: file.name })))
              }}
            />
            <input
              ref={(el) => {
                folderInputRef.current = el
                if (el) {
                  el.setAttribute('webkitdirectory', '')
                  el.setAttribute('directory', '')
                }
              }}
              className="markdown-import-file-input"
              type="file"
              multiple
              onChange={(event) => {
                const files = Array.from(event.target.files || [])
                resetInput(event.target)
                void addIncoming(
                  files.map((file) => ({
                    file,
                    path:
                      (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
                      file.name,
                  })),
                )
              }}
            />
            <input
              ref={zipInputRef}
              className="markdown-import-file-input"
              type="file"
              accept=".zip,application/zip,application/x-zip-compressed"
              multiple
              onChange={(event) => {
                const files = Array.from(event.target.files || [])
                resetInput(event.target)
                void addIncoming(files.map((file) => ({ file, path: file.name })))
              }}
            />

            {totalSelected > 0 && (
              <div className="markdown-import-selection">
                <div className="markdown-import-selection-head">
                  <strong>
                    已选择 {mdFiles.length} 个 Markdown、{imageFiles.length} 张图片、
                    {zipFiles.length} 个 ZIP
                  </strong>
                  <button type="button" className="markdown-import-link" onClick={clearSelection} disabled={busy}>
                    清空
                  </button>
                </div>
                <div className="markdown-import-selection-list">
                  {mdFiles.slice(0, 8).map((item) => (
                    <span key={`md-${item.path}`} className="markdown-import-chip">
                      {item.path}
                    </span>
                  ))}
                  {mdFiles.length > 8 && (
                    <span className="markdown-import-chip">… 另有 {mdFiles.length - 8} 个 Markdown</span>
                  )}
                  {zipFiles.map((item) => (
                    <span key={`zip-${item.path}`} className="markdown-import-chip">
                      ZIP: {item.path}
                    </span>
                  ))}
                  {imageFiles.length > 0 && (
                    <span className="markdown-import-chip">图片 {imageFiles.length} 张</span>
                  )}
                </div>
              </div>
            )}

            {hasExistingContent && (
              <div className="markdown-import-confirm">
                <p>当前文章已有正文，请选择导入方式：</p>
                <div className="markdown-import-modes" role="group" aria-label="导入方式">
                  <button
                    type="button"
                    className={`markdown-import-mode ${mode === 'replace' ? 'is-active' : ''}`}
                    onClick={() => setMode('replace')}
                    disabled={busy}
                  >
                    替换现有正文
                  </button>
                  <button
                    type="button"
                    className={`markdown-import-mode ${mode === 'append' ? 'is-active' : ''}`}
                    onClick={() => setMode('append')}
                    disabled={busy}
                  >
                    追加到现有正文
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="markdown-import-error" role="alert">
                {error}
              </div>
            )}

            <div className="markdown-import-actions">
              <button type="button" className="markdown-import-btn" onClick={onClose} disabled={busy}>
                取消
              </button>
              <button
                type="button"
                className="markdown-import-btn is-primary"
                onClick={() => void handleSubmit()}
                disabled={!canSubmit}
              >
                {busy ? '正在导入并上传图片…' : reading ? '正在读取文件…' : '开始导入'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )

  if (typeof document === 'undefined') return dialog
  return createPortal(dialog, document.body)
}
