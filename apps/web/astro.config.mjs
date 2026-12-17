import node from '@astrojs/node'
import react from '@astrojs/react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'astro/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dirname = path.dirname(fileURLToPath(import.meta.url))

// 首页等静态页面在构建时生成；文章/列表/搜索等页面后续通过 `prerender = false` 走 SSR。
// 环境变量统一放在仓库根目录 .env（envDir 指向根目录）。
export default defineConfig({
  output: 'static',
  adapter: node({ mode: 'standalone' }),
  server: { port: 4321, host: true },
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    envDir: path.resolve(dirname, '../..'),
  },
})
