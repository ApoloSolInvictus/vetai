import { createHash, randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'

interface ApiRequest extends IncomingMessage {
  body?: unknown
}

type ApiResponse = ServerResponse<IncomingMessage> & {
  status: (statusCode: number) => ApiResponse
  json: (value: unknown) => void
}

type MemberRole = 'owner' | 'member'
type OrganizationType = 'clinic' | 'store'

const responseJson = (response: ApiResponse, status: number, value: unknown) => {
  response.setHeader('Cache-Control', 'no-store, max-age=0')
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.status(status).json(value)
}

const getBody = (request: ApiRequest): Record<string, unknown> => {
  if (!request.body || typeof request.body !== 'object' || Array.isArray(request.body)) return {}
  return request.body as Record<string, unknown>
}

const cleanClinicName = (input: unknown) => typeof input === 'string' ? input.trim().replace(/\s+/g, ' ').slice(0, 80) : ''
const normalizeJoinCode = (input: unknown) => typeof input === 'string' ? input.trim().toUpperCase().replace(/[\s-]/g, '') : ''
const validDocumentId = (input: unknown): input is string => typeof input === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(input)
const hashJoinCode = (normalizedCode: string) => createHash('sha256').update(normalizedCode).digest('hex')
const newJoinCode = () => `OV-${randomBytes(16).toString('hex').toUpperCase()}`
const codeIsValid = (code: string) => /^OV[0-9A-F]{32}$/.test(code)
const safeErrorCode = (error: unknown) => {
  if (error && typeof error === 'object' && 'code' in error) {
    if (typeof error.code === 'string') return error.code.slice(0, 80).replace(/[^A-Za-z0-9_.:-]/g, '_')
    if (typeof error.code === 'number' && Number.isInteger(error.code)) return String(error.code)
  }
  return error instanceof Error ? error.name : 'UnknownError'
}
const safeErrorDetail = (error: unknown) => {
  if (!(error instanceof Error)) return ''
  return error.message
    .replace(/Bearer\s+[^\s"']+/gi, 'Bearer [redacted]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted token]')
    .replace(/([?&](?:key|token|access_token|id_token|private_key)=)[^&\s]+/gi, '$1[redacted]')
    .replace(/\s+/g, ' ')
    .slice(0, 240)
}

const clinicSummary = (clinicId: string, clinicName: string, role: MemberRole, organizationType: OrganizationType = 'clinic') => ({ clinicId, clinicName, role, organizationType })

export default async function handler(request: ApiRequest, response: ApiResponse) {
  if (request.method !== 'GET' && request.method !== 'POST') {
    response.setHeader('Allow', 'GET, POST')
    return responseJson(response, 405, { error: 'Método no permitido.' })
  }

  let admin: typeof import('../server/firebase-admin.js')
  try {
    admin = await import('../server/firebase-admin.js')
  } catch (error) {
    return responseJson(response, 503, { error: 'Vercel no pudo cargar Firebase Admin en esta función.', code: safeErrorCode(error) })
  }
  let identity: import('../server/firebase-admin.js').FirebaseRequestIdentity | null
  try {
    identity = await admin.verifyFirebaseRequest(request.headers.authorization)
  } catch {
    return responseJson(response, 503, { error: 'La conexión segura entre Vercel y Firebase no está configurada. Revisa Workload Identity Federation en la guía de despliegue.' })
  }
  if (!identity) return responseJson(response, 401, { error: 'Inicia sesión para administrar clínicas.' })
  const { uid, email: callerEmail, displayName: callerName } = identity

  try {
    const db = admin.getAdminFirestore()
    if (request.method === 'GET') {
      const url = new URL(request.url || '/', 'https://openvet.local')
      const clinicId = url.searchParams.get('clinicId')
      if (!clinicId) {
        const userRef = db.collection('users').doc(uid)
        const [index, account] = await Promise.all([userRef.collection('clinics').get(), userRef.get()])
        return responseJson(response, 200, {
          memberships: index.docs.map((item) => ({ ...item.data(), clinicId: item.id, organizationType: item.data().organizationType === 'store' ? 'store' : 'clinic' })),
          accountType: ['client', 'store', 'clinic'].includes(String(account.data()?.accountType)) ? account.data()?.accountType : account.exists ? 'clinic' : null,
          displayName: account.data()?.displayName || callerName,
        })
      }
      if (!validDocumentId(clinicId)) return responseJson(response, 400, { error: 'La clínica seleccionada no es válida.' })

      const callerRef = db.doc(`clinics/${clinicId}/members/${uid}`)
      const caller = await callerRef.get()
      if (!caller.exists || caller.data()?.active !== true || caller.data()?.role !== 'owner') return responseJson(response, 403, { error: 'Solo la persona propietaria puede administrar las cuentas de la clínica.' })
      const memberDocs = await db.collection('clinics').doc(clinicId).collection('members').get()
      return responseJson(response, 200, {
        members: memberDocs.docs.map((item) => ({
          uid: item.id,
          email: item.data().email || '',
          displayName: item.data().displayName || '',
          role: item.data().role,
          joinedAt: item.data().joinedAt,
        })),
      })
    }

    const body = getBody(request)
    const action = body.action
    const callerMember = (clinicId: string) => db.doc(`clinics/${clinicId}/members/${uid}`)

    if (action === 'createClient') {
      const displayName = cleanClinicName(body.displayName || callerName)
      const userRef = db.collection('users').doc(uid)
      const index = await userRef.collection('clinics').limit(1).get()
      if (!index.empty) return responseJson(response, 409, { error: 'Esta cuenta ya pertenece a una clínica. Cierra sesión o usa otra cuenta para registrarte como cliente.' })
      await userRef.set({ accountType: 'client', displayName, email: callerEmail, updatedAt: new Date().toISOString() }, { merge: true })
      return responseJson(response, 201, { accountType: 'client', displayName })
    }

    if (action === 'create') {
      const clinicName = cleanClinicName(body.clinicName)
      if (clinicName.length < 2) return responseJson(response, 400, { error: 'Escribe un nombre de clínica de al menos 2 caracteres.' })
      const organizationType: OrganizationType = body.organizationType === 'store' ? 'store' : 'clinic'

      // Reuse the first account's UID as the clinic ID so its existing records
      // in clinics/{uid}/{collection}/{recordId} remain in place.
      const clinicId = uid
      const code = newJoinCode()
      const codeHash = hashJoinCode(normalizeJoinCode(code))
      const clinicRef = db.collection('clinics').doc(clinicId)
      const memberRef = callerMember(clinicId)
      const indexRef = db.doc(`users/${uid}/clinics/${clinicId}`)
      const inviteRef = db.doc(`clinicInvites/${codeHash}`)
      const privateRef = db.doc(`clinics/${clinicId}/private/settings`)
      const now = new Date().toISOString()
      const userRef = db.collection('users').doc(uid)

      await db.runTransaction(async (transaction) => {
        const [clinic, member, invite] = await Promise.all([
          transaction.get(clinicRef), transaction.get(memberRef), transaction.get(inviteRef),
        ])
        if (clinic.exists || member.exists) throw new Error('CLINIC_ALREADY_EXISTS')
        if (invite.exists) throw new Error('INVITE_COLLISION')
        transaction.set(clinicRef, { clinicName, organizationType, ownerUid: uid, createdAt: now, updatedAt: now })
        transaction.set(memberRef, { uid, email: callerEmail, displayName: callerName, role: 'owner', active: true, joinedAt: now })
        transaction.set(indexRef, { clinicName, organizationType, role: 'owner', joinedAt: now })
        transaction.set(userRef, { accountType: organizationType, displayName: callerName, email: callerEmail, updatedAt: now }, { merge: true })
        transaction.set(db.doc(`storefronts/${clinicId}`), { storeName: clinicName, organizationType, active: true, createdAt: now, updatedAt: now })
        transaction.set(privateRef, { joinCodeHash: codeHash, joinCodeMasked: `${code.slice(0, 7)}••••••••`, updatedAt: now }, { merge: true })
        transaction.set(inviteRef, { clinicId, active: true, createdAt: now })
      })

      return responseJson(response, 201, { membership: clinicSummary(clinicId, clinicName, 'owner', organizationType), inviteCode: code })
    }

    if (action === 'join') {
      const normalizedCode = normalizeJoinCode(body.joinCode)
      if (!codeIsValid(normalizedCode)) return responseJson(response, 400, { error: 'El código de invitación no tiene el formato esperado.' })
      const codeHash = hashJoinCode(normalizedCode)
      const inviteRef = db.doc(`clinicInvites/${codeHash}`)
      const invite = await inviteRef.get()
      if (!invite.exists || invite.data()?.active !== true || typeof invite.data()?.clinicId !== 'string') {
        return responseJson(response, 404, { error: 'El código no es válido o ya fue revocado. Pídele a la clínica uno nuevo.' })
      }
      const clinicId = invite.data()!.clinicId as string
      if (!validDocumentId(clinicId)) return responseJson(response, 404, { error: 'El código de invitación no es válido.' })
      const clinicRef = db.collection('clinics').doc(clinicId)
      const memberRef = callerMember(clinicId)
      const indexRef = db.doc(`users/${uid}/clinics/${clinicId}`)
      const userRef = db.collection('users').doc(uid)
      const now = new Date().toISOString()
      let clinicName = ''
      let organizationType: OrganizationType = 'clinic'
      let role: MemberRole = 'member'

      await db.runTransaction(async (transaction) => {
        const [currentInvite, clinic, member] = await Promise.all([
          transaction.get(inviteRef), transaction.get(clinicRef), transaction.get(memberRef),
        ])
        if (!currentInvite.exists || currentInvite.data()?.active !== true || currentInvite.data()?.clinicId !== clinicId) throw new Error('INVITE_REVOKED')
        if (!clinic.exists) throw new Error('CLINIC_NOT_FOUND')
        clinicName = clinic.data()?.clinicName as string
        organizationType = clinic.data()?.organizationType === 'store' ? 'store' : 'clinic'
        if (member.exists && member.data()?.active === true) {
          role = member.data()?.role === 'owner' ? 'owner' : 'member'
        } else {
          transaction.set(memberRef, { uid, email: callerEmail, displayName: callerName, role: 'member', active: true, joinedAt: now })
          transaction.set(indexRef, { clinicName, organizationType, role: 'member', joinedAt: now })
          transaction.set(userRef, { accountType: organizationType, displayName: callerName, email: callerEmail, updatedAt: now }, { merge: true })
        }
      })

      return responseJson(response, 200, { membership: clinicSummary(clinicId, clinicName, role, organizationType) })
    }

    if (action === 'rotateInvite') {
      const clinicId = typeof body.clinicId === 'string' ? body.clinicId : ''
      if (!validDocumentId(clinicId)) return responseJson(response, 400, { error: 'Falta la clínica seleccionada.' })
      const memberRef = callerMember(clinicId)
      const privateRef = db.doc(`clinics/${clinicId}/private/settings`)
      const code = newJoinCode()
      const codeHash = hashJoinCode(normalizeJoinCode(code))
      const inviteRef = db.doc(`clinicInvites/${codeHash}`)
      const now = new Date().toISOString()
      await db.runTransaction(async (transaction) => {
        const [member, settings, invite] = await Promise.all([
          transaction.get(memberRef), transaction.get(privateRef), transaction.get(inviteRef),
        ])
        if (!member.exists || member.data()?.role !== 'owner' || member.data()?.active !== true) throw new Error('NOT_OWNER')
        if (invite.exists) throw new Error('INVITE_COLLISION')
        const previousHash = settings.data()?.joinCodeHash
        if (typeof previousHash === 'string') transaction.delete(db.doc(`clinicInvites/${previousHash}`))
        transaction.set(inviteRef, { clinicId, active: true, createdAt: now })
        transaction.set(privateRef, { joinCodeHash: codeHash, joinCodeMasked: `${code.slice(0, 7)}••••••••`, updatedAt: now }, { merge: true })
      })
      return responseJson(response, 200, { inviteCode: code })
    }

    if (action === 'removeMember') {
      const clinicId = typeof body.clinicId === 'string' ? body.clinicId : ''
      const memberUid = typeof body.memberUid === 'string' ? body.memberUid : ''
      if (!validDocumentId(clinicId) || !validDocumentId(memberUid) || memberUid === uid) return responseJson(response, 400, { error: 'Selecciona otra cuenta de la clínica para quitar.' })
      const ownerRef = callerMember(clinicId)
      const targetRef = db.doc(`clinics/${clinicId}/members/${memberUid}`)
      const targetIndexRef = db.doc(`users/${memberUid}/clinics/${clinicId}`)
      await db.runTransaction(async (transaction) => {
        const [owner, target] = await Promise.all([transaction.get(ownerRef), transaction.get(targetRef)])
        if (!owner.exists || owner.data()?.role !== 'owner' || owner.data()?.active !== true) throw new Error('NOT_OWNER')
        if (!target.exists || target.data()?.role === 'owner') throw new Error('INVALID_TARGET')
        transaction.delete(targetRef)
        transaction.delete(targetIndexRef)
      })
      return responseJson(response, 200, { removed: true })
    }

    return responseJson(response, 400, { error: 'Acción de clínica no reconocida.' })
  } catch (error) {
    const code = error instanceof Error ? error.message : ''
    if (code === 'NOT_OWNER') return responseJson(response, 403, { error: 'Solo la persona propietaria puede administrar esta clínica.' })
    if (code === 'INVALID_TARGET') return responseJson(response, 400, { error: 'No se puede quitar a la persona propietaria.' })
    if (code === 'CLINIC_ALREADY_EXISTS') return responseJson(response, 409, { error: 'Esta cuenta ya tiene una clínica creada. Inicia sesión en ella o únete con un código de otra clínica.' })
    if (code === 'CLINIC_NOT_FOUND' || code === 'INVITE_REVOKED') return responseJson(response, 404, { error: 'El código de invitación no es válido o la invitación fue revocada.' })
    const diagnosticCode = safeErrorCode(error)
    const diagnosticDetail = safeErrorDetail(error)
    console.error('[api/clinics] Firebase operation failed', { name: error instanceof Error ? error.name : 'UnknownError', code: diagnosticCode, detail: diagnosticDetail })
    return responseJson(response, 503, {
      error: `No se pudo completar la operación de clínica. Código técnico: ${diagnosticCode}.${diagnosticDetail ? ` Detalle: ${diagnosticDetail}` : ''}`,
      code: diagnosticCode,
    })
  }
}
