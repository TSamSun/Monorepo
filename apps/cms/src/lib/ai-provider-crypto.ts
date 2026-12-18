import crypto from 'node:crypto'

function getEncryptionKey(): Buffer {
  const secret = (process.env.PAYLOAD_SECRET || '').trim()
  if (!secret) {
    throw new Error('PAYLOAD_SECRET 未配置，无法加密保存 AI 供应商密钥')
  }
  return crypto.createHash('sha256').update(`${secret}:ai-provider-key`).digest()
}

/** AES-256-GCM 加密供应商 API Key；格式 v1:iv:tag:cipher。 */
export function encryptSecret(plain: string): string {
  const value = plain.trim()
  if (!value) return ''
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv)
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`
}

export function decryptSecret(encrypted: string | null | undefined): string {
  if (!encrypted) return ''
  const parts = encrypted.split(':')
  if (parts.length !== 4 || parts[0] !== 'v1') return ''
  try {
    const iv = Buffer.from(parts[1], 'base64')
    const tag = Buffer.from(parts[2], 'base64')
    const data = Buffer.from(parts[3], 'base64')
    const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
  } catch {
    return ''
  }
}

export function getSecretLast4(secret: string): string {
  const value = secret.trim()
  if (!value) return ''
  return value.length <= 4 ? value : value.slice(-4)
}

export function maskSecret(last4: string | null | undefined): string {
  const suffix = (last4 || '').trim()
  return suffix ? `••••••••${suffix}` : '未配置'
}
