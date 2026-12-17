import React from 'react'

export const metadata = {
  title: 'CMS',
  description: '个人站内容管理后台',
}

export default function RootLayout(props: { children: React.ReactNode }) {
  const { children } = props

  return (
    <html lang="zh-CN">
      <body>
        <main>{children}</main>
      </body>
    </html>
  )
}
