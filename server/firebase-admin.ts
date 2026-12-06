import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

export function getAdminApp() {
  const existing = getApps()[0]
  if (existing) return existing

  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n')
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error('Firebase Admin is not configured.')
  }

  return initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    projectId,
  })
}

export async function verifyFirebaseRequest(authorization: string | undefined): Promise<string | null> {
  if (!authorization?.startsWith('Bearer ')) return null
  const app = getAdminApp()
  try {
    const token = authorization.slice('Bearer '.length).trim()
    if (!token) return null
    const decoded = await getAuth(app).verifyIdToken(token)
    return decoded.uid
  } catch {
    return null
  }
}

export function getAdminFirestore() {
  return getFirestore(getAdminApp())
}

export function getAdminAuth() {
  return getAuth(getAdminApp())
}
