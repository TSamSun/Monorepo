import { createHmac, timingSafeEqual } from 'node:crypto'

const TOKEN_VERSION = 1
const TOKEN_KIND = 'post-preview'
export const PREVIEW_TOKEN_TTL_SECONDS = 60 * 60

export interface PreviewTokenPayload {
  v: number
  kind: typeof TOKEN_KIND
  postId: number | string
  slug: string
  iat: number
  exp: number
}

function getSecret(): string {
  const secret = process.env.PAYLOAD_SECRET
  if (!secret || secret.length < 32) {
    throw new Error('PAYLOAD_SECRET 未配置或长度不足，无法签发/校验预览令牌')
  }
  return secret
}

function sign(data: string): Buffer {
  return createHmac('sha256', getSecret()).update(data).digest()
}

export function signPreviewToken(input: {
  postId: number | string
  slug: string
  ttlSeconds?: number
}): string {
  const now = Math.floor(Date.now() / 1000)
  const payload: PreviewTokenPayload = {
    v: TOKEN_VERSION,
    kind: TOKEN_KIND,
    postId: input.postId,
    slug: input.slug,
    iat: now,
    exp: now + (input.ttlSeconds ?? PREVIEW_TOKEN_TTL_SECONDS),
  }
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const signature = sign(body).toString('base64url')
  return `${body}.${signature}`
}

export function verifyPreviewToken(token: string): PreviewTokenPayload | null {
  if (typeof token !== 'string' || !token.includes('.')) return null
  const [body, signature] = token.split('.')
  if (!body || !signature) return null
  try {
    const expected = sign(body)
    const provided = Buffer.from(signature, 'base64url')
    if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
      return null
    }
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as Partial<PreviewTokenPayload>
    if (
      parsed.v !== TOKEN_VERSION ||
      parsed.kind !== TOKEN_KIND ||
      (typeof parsed.postId !== 'number' && typeof parsed.postId !== 'string') ||
      typeof parsed.slug !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null
    }
    return parsed as PreviewTokenPayload
  } catch {
    return null
  }
}
