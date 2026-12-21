'use client'

import { useRouter } from 'next/navigation'
import React, { useRef, useState } from 'react'
import {
  FormSubmit,
  useConfig,
  useDocumentInfo,
  useEditDepth,
  useForm,
  useFormModified,
  useHotkey,
  useOperation,
  useTranslation,
} from '@payloadcms/ui'

interface ProviderSaveButtonProps {
  label?: string
}

function normalizePath(path: string): string {
  const withSlash = path.startsWith('/') ? path : `/${path}`
  return withSlash.replace(/\/+$/, '') || '/'
}

/**
 * 供应商设置页（图库供应商 / AI 供应商）的保存按钮：
 * 复用 Payload 表单校验与提交逻辑，保存成功后返回列表页；校验失败留在当前页展示真实错误。
 */
export const ProviderSaveButton: React.FC<ProviderSaveButtonProps> = ({ label: labelProp }) => {
  const { collectionSlug } = useDocumentInfo()
  const { config } = useConfig()
  const { submit } = useForm()
  const modified = useFormModified()
  const editDepth = useEditDepth()
  const operation = useOperation()
  const { t } = useTranslation()
  const router = useRouter()
  const ref = useRef<HTMLButtonElement | null>(null)
  const [saving, setSaving] = useState(false)
  const disabled = saving || (operation === 'update' && !modified)
  const adminBase = normalizePath(config.routes.admin || '/admin')
  const listURL = `${adminBase}/collections/${collectionSlug || ''}`

  useHotkey(
    {
      cmdCtrlKey: true,
      editDepth,
      keyCodes: ['s'],
    },
    (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (!disabled && ref.current) ref.current.click()
    },
  )

  const handleSubmit = async () => {
    if (disabled) return
    setSaving(true)
    try {
      const result = await submit()
      if (result && result.res && result.res.ok) {
        router.push(listURL)
        router.refresh()
      }
    } catch {
      // submit 内部已展示错误提示，保留在当前页面供修正
    } finally {
      setSaving(false)
    }
  }

  return (
    <FormSubmit
      buttonId="action-save"
      disabled={disabled}
      onClick={() => void handleSubmit()}
      ref={ref}
      size="medium"
      type="button"
    >
      {saving ? '保存中…' : labelProp || t('general:save')}
    </FormSubmit>
  )
}
