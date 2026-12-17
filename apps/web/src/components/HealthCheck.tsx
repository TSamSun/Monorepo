import { useState } from 'react'

interface Props {
  cmsBase?: string
}

type Status = 'idle' | 'loading' | 'ok' | 'error'

interface CheckResult {
  web: string
  cms: string
}

export default function HealthCheck({ cmsBase = '' }: Props) {
  const [status, setStatus] = useState<Status>('idle')
  const [result, setResult] = useState<CheckResult | null>(null)

  async function runCheck() {
    setStatus('loading')
    try {
      const [webResponse, cmsResponse] = await Promise.all([
        fetch('/healthz', { cache: 'no-store' }),
        fetch(`${cmsBase}/api/health`, { cache: 'no-store' }),
      ])
      const web = (await webResponse.json()) as { ok?: boolean }
      const cms = (await cmsResponse.json()) as { ok?: boolean }
      const next: CheckResult = {
        web: webResponse.ok && web.ok ? '正常' : '异常',
        cms: cmsResponse.ok && cms.ok ? '正常' : '异常',
      }
      setResult(next)
      setStatus(next.web === '正常' && next.cms === '正常' ? 'ok' : 'error')
    } catch {
      setResult({ web: '不可用', cms: '不可用' })
      setStatus('error')
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-white/70 p-6 shadow-[0_18px_50px_-32px_rgba(23,23,28,0.45)]">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-muted uppercase">React Island</p>
          <h3 className="mt-1 text-lg font-semibold">服务连通性自检</h3>
          <p className="mt-1 text-sm text-muted">
            此卡片由 React 水合，点击后同时请求 Astro SSR 与 Payload API。
          </p>
        </div>
        <button
          type="button"
          onClick={runCheck}
          disabled={status === 'loading'}
          className="shrink-0 rounded-full bg-ink px-4 py-2 text-sm font-medium text-paper transition hover:bg-accent disabled:cursor-wait disabled:opacity-60"
        >
          {status === 'loading' ? '检测中…' : '运行检测'}
        </button>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-xl border border-line/80 bg-paper/70 px-4 py-3">
          <dt className="text-muted">Astro Web</dt>
          <dd className="mt-1 font-semibold">{result?.web ?? '未检测'}</dd>
        </div>
        <div className="rounded-xl border border-line/80 bg-paper/70 px-4 py-3">
          <dt className="text-muted">Payload CMS</dt>
          <dd className="mt-1 font-semibold">{result?.cms ?? '未检测'}</dd>
        </div>
      </dl>
    </div>
  )
}
