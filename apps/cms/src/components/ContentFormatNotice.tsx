'use client'

import React from 'react'
import { useFormFields } from '@payloadcms/ui'

export const ContentFormatNotice: React.FC = () => {
  const format = useFormFields(
    ([fields]) => (fields?.contentFormat?.value as string | undefined) ?? 'lexical',
  )
  const isMarkdown = format === 'markdown'

  return (
    <div
      style={{
        marginBottom: 18,
        padding: '10px 12px',
        borderRadius: 6,
        border: '1px solid var(--theme-warning-300, #f0c36d)',
        background: 'var(--theme-warning-50, rgba(245, 158, 11, 0.1))',
        fontSize: 13,
        lineHeight: 1.65,
      }}
    >
      <div>
        <strong>当前生效正文：</strong>
        {isMarkdown ? 'Markdown（contentMarkdown）' : 'Lexical 富文本（content）'}
      </div>
      <div style={{ marginTop: 2 }}>
        切换正文格式只会改变预览/前台渲染来源，不会自动转换或删除另一字段的内容。请确保当前格式与填写的字段一致，避免两份内容漂移。
      </div>
    </div>
  )
}
