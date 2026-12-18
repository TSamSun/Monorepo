'use client'

import React from 'react'

export const AiProviderKeyCell: React.FC<{ cellData?: unknown }> = ({ cellData }) => {
  const last4 = typeof cellData === 'string' ? cellData.trim() : ''
  return (
    <span className="ai-provider-key-cell" title="API Key 仅显示后 4 位掩码">
      {last4 ? `••••••••${last4}` : '未配置'}
    </span>
  )
}
