import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

export type HaciendaEnvironment = 'sandbox' | 'production'
export type HaciendaIdType = '01' | '02' | '03' | '04'

export interface HaciendaCredentials {
  environment: HaciendaEnvironment
  taxpayerIdType: HaciendaIdType
  taxpayerId: string
  username: string
  password: string
  p12Base64: string
  p12Pin: string
}

export interface StoredHaciendaCredentials {
  version: 1
  iv: string
  tag: string
  ciphertext: string
  environment: HaciendaEnvironment
  taxpayerIdType: HaciendaIdType
  taxpayerIdMasked: string
  usernameMasked: string
  updatedAt: string
}

function encryptionKey(): Buffer {
  const raw = process.env.CREDENTIAL_ENCRYPTION_KEY
  if (!raw || !/^[a-fA-F0-9]{64}$/.test(raw)) {
    throw new Error('CREDENTIAL_ENCRYPTION_KEY must be 32 bytes encoded as 64 hexadecimal characters.')
  }
  return Buffer.from(raw, 'hex')
}

export function encryptCredentials(credentials: HaciendaCredentials): StoredHaciendaCredentials {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv)
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify({
      username: credentials.username,
      password: credentials.password,
      p12Base64: credentials.p12Base64,
      p12Pin: credentials.p12Pin,
      taxpayerId: credentials.taxpayerId,
    }), 'utf8'),
    cipher.final(),
  ])

  return {
    version: 1,
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64'),
    environment: credentials.environment,
    taxpayerIdType: credentials.taxpayerIdType,
    taxpayerIdMasked: `••••${credentials.taxpayerId.slice(-4)}`,
    usernameMasked: `${credentials.username.slice(0, 2)}••••`,
    updatedAt: new Date().toISOString(),
  }
}

export function decryptCredentials(stored: StoredHaciendaCredentials): HaciendaCredentials {
  if (stored.version !== 1) throw new Error('Unsupported credential record version.')
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(stored.iv, 'base64'))
  decipher.setAuthTag(Buffer.from(stored.tag, 'base64'))
  const cleartext = Buffer.concat([
    decipher.update(Buffer.from(stored.ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8')
  const privateValues = JSON.parse(cleartext) as Pick<HaciendaCredentials, 'username' | 'password' | 'p12Base64' | 'p12Pin' | 'taxpayerId'>
  return {
    ...privateValues,
    environment: stored.environment,
    taxpayerIdType: stored.taxpayerIdType,
    taxpayerId: privateValues.taxpayerId,
  }
}

export function validateHaciendaCredentials(input: unknown): HaciendaCredentials | null {
  if (!input || typeof input !== 'object') return null
  const value = input as Record<string, unknown>
  const environments: HaciendaEnvironment[] = ['sandbox', 'production']
  const idTypes: HaciendaIdType[] = ['01', '02', '03', '04']

  if (typeof value.environment !== 'string' || !environments.includes(value.environment as HaciendaEnvironment)) return null
  if (typeof value.taxpayerIdType !== 'string' || !idTypes.includes(value.taxpayerIdType as HaciendaIdType)) return null
  if (typeof value.taxpayerId !== 'string' || !/^\d{9,12}$/.test(value.taxpayerId)) return null
  if (typeof value.username !== 'string' || value.username.trim().length < 3 || value.username.length > 200) return null
  if (typeof value.password !== 'string' || value.password.length < 1 || value.password.length > 500) return null
  if (typeof value.p12Pin !== 'string' || value.p12Pin.length < 1 || value.p12Pin.length > 200) return null
  if (typeof value.p12Base64 !== 'string' || value.p12Base64.length < 8 || value.p12Base64.length > 700_000) return null
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value.p12Base64) || value.p12Base64.length % 4 !== 0) return null

  const p12 = Buffer.from(value.p12Base64, 'base64')
  if (p12.length < 64 || p12.length > 512_000 || p12.toString('base64') !== value.p12Base64) return null

  return {
    environment: value.environment as HaciendaEnvironment,
    taxpayerIdType: value.taxpayerIdType as HaciendaIdType,
    taxpayerId: value.taxpayerId,
    username: value.username.trim(),
    password: value.password,
    p12Base64: value.p12Base64,
    p12Pin: value.p12Pin,
  }
}
