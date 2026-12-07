import type { IncomingMessage, ServerResponse } from 'node:http'
import type { StoredHaciendaCredentials } from '../../server/hacienda-credentials.js'

interface ApiRequest extends IncomingMessage {
  body?: unknown
}

type ApiResponse = ServerResponse<IncomingMessage> & {
  status: (statusCode: number) => ApiResponse
  json: (value: unknown) => void
}

function respond(response: ApiResponse, status: number, value: unknown) {
  response.setHeader('Cache-Control', 'no-store, max-age=0')
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.status(status).json(value)
}

const safeErrorCode = (error: unknown) => {
  if (error && typeof error === 'object' && 'code' in error && typeof error.code === 'string') return error.code.slice(0, 80)
  return error instanceof Error ? error.name : 'UnknownError'
}

async function readRequestBody(request: ApiRequest): Promise<unknown> {
  if (request.body !== undefined) return request.body
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buffer.length
    if (total > 900_000) throw new Error('Request body too large.')
    chunks.push(buffer)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

export default async function handler(request: ApiRequest, response: ApiResponse) {
  if (request.method !== 'GET' && request.method !== 'POST' && request.method !== 'DELETE') {
    response.setHeader('Allow', 'GET, POST, DELETE')
    return respond(response, 405, { error: 'Método no permitido.' })
  }

  let admin: typeof import('../../server/firebase-admin.js')
  try {
    admin = await import('../../server/firebase-admin.js')
  } catch (error) {
    return respond(response, 503, { error: 'Vercel no pudo cargar Firebase Admin en esta función.', code: safeErrorCode(error) })
  }
  let identity: import('../../server/firebase-admin.js').FirebaseRequestIdentity | null
  try {
    identity = await admin.verifyFirebaseRequest(request.headers.authorization)
  } catch {
    return respond(response, 503, { error: 'La conexión segura entre Vercel y Firebase no está configurada. Revisa Workload Identity Federation en la guía de despliegue.' })
  }
  if (!identity) return respond(response, 401, { error: 'Inicia sesión para administrar la conexión de Hacienda.' })
  const { uid } = identity

  try {
    const db = admin.getAdminFirestore()
    let body: unknown
    if (request.method === 'POST') {
      try {
        body = await readRequestBody(request)
      } catch {
        return respond(response, 400, { error: 'El formulario está incompleto o supera el tamaño permitido.' })
      }
    }
    const bodyClinicId = body && typeof body === 'object' ? (body as Record<string, unknown>).clinicId : undefined
    const url = new URL(request.url || '/', 'https://openvet.local')
    const clinicId = typeof bodyClinicId === 'string' ? bodyClinicId : url.searchParams.get('clinicId') || ''
    if (!clinicId || !/^[A-Za-z0-9_-]{1,128}$/.test(clinicId)) return respond(response, 400, { error: 'Falta la clínica seleccionada.' })
    const member = await db.doc(`clinics/${clinicId}/members/${uid}`).get()
    if (!member.exists || member.data()?.active !== true) return respond(response, 403, { error: 'Tu cuenta no pertenece a esta clínica.' })
    if (member.data()?.role !== 'owner') return respond(response, 403, { error: 'Solo la persona propietaria puede administrar las credenciales de Hacienda.' })
    const credentialsRef = db.doc(`clinics/${clinicId}/private/hacienda`)

    if (request.method === 'GET') {
      const snapshot = await credentialsRef.get()
      if (!snapshot.exists) return respond(response, 200, { configured: false })
      const stored = snapshot.data() as StoredHaciendaCredentials
      return respond(response, 200, {
        configured: true,
        environment: stored.environment,
        taxpayerIdType: stored.taxpayerIdType,
        taxpayerId: stored.taxpayerIdMasked,
        username: stored.usernameMasked,
        updatedAt: stored.updatedAt,
      })
    }

    if (request.method === 'DELETE') {
      await credentialsRef.delete()
      return respond(response, 200, { configured: false })
    }

    let credentialsTools: typeof import('../../server/hacienda-credentials.js')
    try {
      credentialsTools = await import('../../server/hacienda-credentials.js')
    } catch (error) {
      return respond(response, 503, { error: 'Vercel no pudo cargar el módulo seguro de credenciales.', code: safeErrorCode(error) })
    }
    const credentials = credentialsTools.validateHaciendaCredentials(body)
    if (!credentials) return respond(response, 400, { error: 'Revisa el ambiente, identificación, usuario, contraseña, archivo .p12 y PIN.' })

    try {
      const { Environment, HaciendaClient, loadP12 } = await import('@dojocoding/hacienda-sdk')
      const client = new HaciendaClient({
        environment: credentials.environment === 'sandbox' ? Environment.Sandbox : Environment.Production,
        credentials: { username: credentials.username, password: credentials.password },
      })
      await client.authenticate()
      await loadP12(Buffer.from(credentials.p12Base64, 'base64'), credentials.p12Pin)
    } catch {
      return respond(response, 422, { error: 'No se pudo cargar el SDK o validar las credenciales/certificado en ese ambiente. Revisa el usuario, contraseña, .p12 y PIN.' })
    }

    const encrypted = credentialsTools.encryptCredentials(credentials)
    await credentialsRef.set(encrypted)
    return respond(response, 200, {
      configured: true,
      environment: encrypted.environment,
      taxpayerId: encrypted.taxpayerIdMasked,
      username: encrypted.usernameMasked,
      updatedAt: encrypted.updatedAt,
    })
  } catch {
    return respond(response, 503, { error: 'El servidor no está configurado para guardar credenciales. Revisa las variables privadas de Vercel y Firestore.' })
  }
}
