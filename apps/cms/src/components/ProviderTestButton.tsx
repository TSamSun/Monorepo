'use client'

import React from 'react'

export type ProviderTestState = {
  status: 'testing' | 'ok' | 'error'
  message?: string
}

export type ProviderSummaryTone = 'on' | 'off' | 'default' | 'error'

export interface ProviderSummaryItem {
  key: string
  label: string
  tone?: ProviderSummaryTone
}

export interface ProviderTestProgress {
  done: number
  total: number
}

/** 清理展示文案：去换行/折叠空白并限制长度，避免上游异常长文本破坏行内布局（不回显密钥）。 */
export function sanitizeProviderTestMessage(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  const cleaned = raw.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim()
  return cleaned.length > 160 ? `${cleaned.slice(0, 157)}…` : cleaned
}

export const ProviderTestResult: React.FC<{ state?: ProviderTestState }> = ({ state }) => {
  if (!state) return null
  const tone = state.status === 'testing' ? 'is-testing' : state.status === 'ok' ? 'is-ok' : 'is-error'
  const text =
    state.status === 'testing' ? '测试中…' : state.message || (state.status === 'ok' ? '连接成功' : '连接失败')
  return (
    <span
      className={`provider-list__test-result ${tone}`}
      data-test-status={state.status}
      role="status"
      title={text}
    >
      {text}
    </span>
  )
}

export const ProviderTestButton: React.FC<{
  name: string
  state?: ProviderTestState
  disabled?: boolean
  onTest: () => void
}> = ({ name, state, disabled, onTest }) => {
  const testing = state?.status === 'testing'
  return (
    <button
      type="button"
      className="btn btn--style-secondary btn--size-small provider-list__test"
      aria-label={`测试连接 ${name}`}
      disabled={testing || disabled}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onTest()
      }}
    >
      {testing ? '测试中…' : '测试'}
    </button>
  )
}

export const ProviderOverviewBar: React.FC<{
  items: ProviderSummaryItem[]
  testingAll: boolean
  progress?: ProviderTestProgress | null
  summary: string | null
  onTestAll: () => void
}> = ({ items, testingAll, progress, summary, onTestAll }) => (
  <section className="provider-list__summary provider-summary" aria-label="供应商配置总览" data-ac="AC-002">
    <div className="provider-summary__items">
      {items.map((item) => (
        <span
          key={item.key}
          className={`provider-summary__badge is-${item.tone || 'off'}`}
          data-summary={item.key}
        >
          {item.label}
        </span>
      ))}
    </div>
    <div className="provider-summary__actions">
      {summary ? (
        <span className="provider-summary__result" data-test-summary role="status">
          {summary}
        </span>
      ) : null}
      <button
        type="button"
        className="btn btn--style-secondary btn--size-small provider-summary__test-all"
        data-test-all
        disabled={testingAll}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          onTestAll()
        }}
      >
        {testingAll
          ? `测试中…${progress ? `（${progress.done}/${progress.total}）` : ''}`
          : '测试全部已启用连接'}
      </button>
    </div>
  </section>
)
