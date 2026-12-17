import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { SITE_NAME } from '@site/shared'
import { config as loadEnv } from 'dotenv'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Users } from './collections/Users'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

// 环境变量集中在仓库根目录 .env；Next.js 自身的 env 加载不会覆盖已存在的变量。
loadEnv({ path: path.resolve(dirname, '../../..', '.env') })

export default buildConfig({
  admin: {
    user: Users.slug,
    meta: {
      titleSuffix: ` | ${SITE_NAME}`,
    },
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [Users],
  cors: (process.env.CORS_ORIGINS || 'http://localhost:4321')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  endpoints: [
    {
      path: '/health',
      method: 'get',
      handler: () =>
        Response.json({
          ok: true,
          service: 'cms',
        }),
    },
  ],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URL || '',
    },
    push: process.env.NODE_ENV !== 'production',
  }),
  sharp,
})
