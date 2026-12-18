'use client'

import React, { useState } from 'react'
import { useDocumentInfo, useField, useFormFields } from '@payloadcms/ui'

export const AiProviderKeyField: React.FC = () => {
  const { value, setValue } = useField<string>({ path: 'apiKeyInput' })
  const { id } = useDocumentInfo()
  const fields = useFormFields(([allFields]) => ({
    name: allFields?.name?.value,
    type: allFields?.type?.value,
    baseUrl: allFields?.baseUrl?.value,
    model: allFields?.model?.value,
    apiKeyLast4: allFields?.apiKeyLast4?.value,
  }))
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)
  const last4 = typeof fields.apiKeyLast4 === 'string' ? fields.apiKeyLast4.trim() : ''
  const inputValue = typeof value === 'string' ? value : ''

  const handleTest = async () => {
    setTesting(true)
    setResult(null)
    try {
      const response = await fetch('/api/ai-provider/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          id: id ?? undefined,
          name: typeof fields.name === 'string' ? fields.name : undefined,
          type: typeof fields.type === 'string' ? fields.type : undefined,
          baseUrl: typeof fields.baseUrl === 'string' ? fields.baseUrl : undefined,
          model: typeof fields.model === 'string' ? fields.model : undefined,
          apiKey: inputValue.trim() || undefined,
        }),
      })
      let data: { ok?: boolean; message?: string; error?: string } | null = null
      try {
        data = (await response.json()) as { ok?: boolean; message?: string; error?: string }
      } catch {
        data = null
      }
      if (!response.ok) {
        throw new Error(data?.error || `测试请求失败（HTTP ${response.status}）`)
      }
      setResult({
        ok: Boolean(data?.ok),
        message: data?.message || (data?.ok ? '连接成功' : '连接失败'),
      })
    } catch (error) {
      setResult({
        ok: false,
        message: error instanceof Error ? error.message : '测试连接失败',
      })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="ai-provider-key-field">
      <label className="ai-provider-key-field__label" htmlFor="field-apiKeyInput">
        API Key
      </label>
      <div className="ai-provider-key-field__row">
        <input
          id="field-apiKeyInput"
          className="ai-provider-key-field__input"
          type="password"
          autoComplete="new-password"
          spellCheck={false}
          value={inputValue}
          onChange={(event) => setValue(event.target.value)}
          placeholder={
            last4
              ? `已配置（••••••••${last4}），留空保持不变；输入新 Key 可覆盖`
              : '输入 API Key（保存后加密，不会回显）'
          }
        />
        <button
          type="button"
          className="ai-provider-key-field__test"
          disabled={testing}
          onClick={() => void handleTest()}
        >
          {testing ? '测试中…' : '测试连接'}
        </button>
      </div>
      <p className="ai-provider-key-field__hint">
        Key 使用 AES-256-GCM 加密保存，仅服务端解密使用；列表与接口只返回后 4 位掩码，绝不下发浏览器。
        {last4 ? ` 当前已配置（掩码 ••••••••${last4}）。` : ''}
      </p>
      {result && (
        <div
          className={`ai-provider-key-field__result ${result.ok ? 'is-ok' : 'is-error'}`}
          role="status"
        >
          {result.message}
        </div>
      )}
    </div>
  )
}
