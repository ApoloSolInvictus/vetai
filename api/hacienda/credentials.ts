import { Environment, HaciendaClient, loadP12 } from '@dojocoding/hacienda-sdk'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { getAdminFirestore, verifyFirebaseRequest } from '../../server/firebase-admin'
import {
  encryptCredentials,
  validateHaciendaCredentials,
  type StoredHaciendaCredentials,
} from '../../server/hacienda-credentials'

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

  let uid: string | null
  try {
    uid = await verifyFirebaseRequest(request.headers.authorization)
  } catch {
    return respond(response, 503, { error: 'El servidor no está configurado para verificar cuentas Firebase. Revisa las variables privadas de Vercel.' })
  }
  if (!uid) return respond(response, 401, { error: 'Inicia sesión para administrar la conexión de Hacienda.' })

  try {
    const credentialsRef = getAdminFirestore().doc(`clinics/${uid}/private/hacienda`)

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

    let input: unknown
    try {
      input = await readRequestBody(request)
    } catch {
      return respond(response, 400, { error: 'El formulario está incompleto o supera el tamaño permitido.' })
    }
    const credentials = validateHaciendaCredentials(input)
    if (!credentials) return respond(response, 400, { error: 'Revisa el ambiente, identificación, usuario, contraseña, archivo .p12 y PIN.' })

    try {
      const client = new HaciendaClient({
        environment: credentials.environment === 'sandbox' ? Environment.Sandbox : Environment.Production,
        credentials: { username: credentials.username, password: credentials.password },
      })
      await client.authenticate()
    } catch {
      return respond(response, 422, { error: 'Hacienda no pudo validar el acceso en ese ambiente. Revisa el usuario, contraseña y entorno.' })
    }

    try {
      await loadP12(Buffer.from(credentials.p12Base64, 'base64'), credentials.p12Pin)
    } catch {
      return respond(response, 422, { error: 'No se pudo abrir el certificado .p12. Revisa el archivo y el PIN.' })
    }

    const encrypted = encryptCredentials(credentials)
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
