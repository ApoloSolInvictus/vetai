import type { Credential } from 'firebase-admin/app'
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { Firestore as GoogleFirestore, type Settings as GoogleFirestoreSettings } from '@google-cloud/firestore'
import { ExternalAccountClient } from 'google-auth-library'
import { getVercelOidcToken } from '@vercel/oidc'

type WorkloadIdentityAuthClient = NonNullable<ReturnType<typeof ExternalAccountClient.fromJSON>>

let workloadIdentityAuthClient: WorkloadIdentityAuthClient | null | undefined
let workloadIdentityFirestore: GoogleFirestore | null = null

const getWorkloadIdentityAuthClient = (): WorkloadIdentityAuthClient | null => {
  if (workloadIdentityAuthClient !== undefined) return workloadIdentityAuthClient
  const projectNumber = process.env.GCP_PROJECT_NUMBER
  const serviceAccountEmail = process.env.GCP_SERVICE_ACCOUNT_EMAIL
  const poolId = process.env.GCP_WORKLOAD_IDENTITY_POOL_ID
  const providerId = process.env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID
  const hasAnySetting = [projectNumber, serviceAccountEmail, poolId, providerId].some(Boolean)
  if (!hasAnySetting) {
    workloadIdentityAuthClient = null
    return null
  }
  if (!projectNumber || !serviceAccountEmail || !poolId || !providerId) {
    throw new Error('Google Workload Identity Federation is only partially configured.')
  }

  const identityProviderResource = `//iam.googleapis.com/projects/${projectNumber}/locations/global/workloadIdentityPools/${poolId}/providers/${providerId}`
  const vercelTokenAudience = process.env.GCP_AUDIENCE || `https:${identityProviderResource}`
  const externalAccount = ExternalAccountClient.fromJSON({
    type: 'external_account',
    audience: identityProviderResource,
    subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
    token_url: 'https://sts.googleapis.com/v1/token',
    service_account_impersonation_url: `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${serviceAccountEmail}:generateAccessToken`,
    subject_token_supplier: {
      getSubjectToken: () => getVercelOidcToken({ audience: vercelTokenAudience }),
    },
  })
  if (!externalAccount) throw new Error('Google no aceptó la configuración de Workload Identity Federation.')
  workloadIdentityAuthClient = externalAccount
  return externalAccount
}

const getWorkloadIdentityCredential = (): Credential | null => {
  const externalAccount = getWorkloadIdentityAuthClient()
  if (!externalAccount) return null
  return {
    async getAccessToken() {
      const response = await externalAccount.getAccessToken()
      if (!response.token) throw new Error('Google no devolvió un token temporal para Firebase.')
      const expiresIn = Number((response.res?.data as { expires_in?: unknown } | undefined)?.expires_in) || 3600
      return { access_token: response.token, expires_in: expiresIn }
    },
  }
}

export function getAdminApp() {
  const existing = getApps()[0]
  if (existing) return existing

  const projectId = process.env.GCP_PROJECT_ID || process.env.FIREBASE_ADMIN_PROJECT_ID
  if (!projectId) throw new Error('Falta GCP_PROJECT_ID para inicializar Firebase Admin.')

  const workloadIdentityCredential = getWorkloadIdentityCredential()
  if (workloadIdentityCredential) {
    return initializeApp({ credential: workloadIdentityCredential, projectId })
  }

  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n')
  if (!clientEmail || !privateKey) throw new Error('Configura Google Workload Identity Federation o las variables FIREBASE_ADMIN_* heredadas.')

  return initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    projectId,
  })
}

export type FirebaseRequestIdentity = { uid: string; email: string; displayName: string }

export async function verifyFirebaseRequest(authorization: string | undefined): Promise<FirebaseRequestIdentity | null> {
  if (!authorization?.startsWith('Bearer ')) return null
  const app = getAdminApp()
  try {
    const token = authorization.slice('Bearer '.length).trim()
    if (!token) return null
    const decoded = await getAuth(app).verifyIdToken(token)
    return {
      uid: decoded.uid,
      email: decoded.email || '',
      displayName: decoded.name || decoded.email?.split('@')[0] || 'Usuario Open Vet',
    }
  } catch {
    return null
  }
}

export function getAdminFirestore() {
  const externalAccount = getWorkloadIdentityAuthClient()
  if (externalAccount) {
    if (!workloadIdentityFirestore) {
      const projectId = process.env.GCP_PROJECT_ID || process.env.FIREBASE_ADMIN_PROJECT_ID
      if (!projectId) throw new Error('Falta GCP_PROJECT_ID para inicializar Firestore.')
      // Firebase Admin's Firestore adapter rejects custom credential instances.
      // The Google Cloud Firestore REST transport accepts the Vercel OIDC client.
      workloadIdentityFirestore = new GoogleFirestore({
        projectId,
        preferRest: true,
        authClient: externalAccount,
      } as GoogleFirestoreSettings & { authClient: WorkloadIdentityAuthClient })
    }
    return workloadIdentityFirestore
  }
  return getFirestore(getAdminApp())
}

