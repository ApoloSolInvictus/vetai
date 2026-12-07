import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore'
import { emptyData } from './data'
import { firebaseDb } from './firebase'
import { syncPublicStoreProduct } from './storefrontData'
import type { Product, VetAIData } from './types'

const clinicCollectionNames: (keyof VetAIData)[] = [
  'clients', 'patients', 'appointments', 'notes', 'prescriptions', 'vaccines', 'products', 'services', 'movements', 'invoices',
]

const requireDatabase = () => {
  if (!firebaseDb) throw new Error('Firebase Firestore no está configurado.')
  return firebaseDb
}

const readCollection = async <T,>(clinicId: string, name: keyof VetAIData): Promise<T[]> => {
  const db = requireDatabase()
  const snapshot = await getDocs(collection(db, 'clinics', clinicId, name))
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }) as T)
}

export async function readClinicData(clinicId: string): Promise<VetAIData> {
  const [clients, patients, appointments, notes, prescriptions, vaccines, products, services, movements, invoices] = await Promise.all([
    readCollection<VetAIData['clients'][number]>(clinicId, 'clients'),
    readCollection<VetAIData['patients'][number]>(clinicId, 'patients'),
    readCollection<VetAIData['appointments'][number]>(clinicId, 'appointments'),
    readCollection<VetAIData['notes'][number]>(clinicId, 'notes'),
    readCollection<VetAIData['prescriptions'][number]>(clinicId, 'prescriptions'),
    readCollection<VetAIData['vaccines'][number]>(clinicId, 'vaccines'),
    readCollection<VetAIData['products'][number]>(clinicId, 'products'),
    readCollection<VetAIData['services'][number]>(clinicId, 'services'),
    readCollection<VetAIData['movements'][number]>(clinicId, 'movements'),
    readCollection<VetAIData['invoices'][number]>(clinicId, 'invoices'),
  ])
  return { clients, patients, appointments, notes, prescriptions, vaccines, products, services, movements, invoices }
}

export const hasClinicRecords = (data: VetAIData) => Object.values(data).some((records) => records.length > 0)

export async function syncClinicData(clinicId: string, previousData: VetAIData, data: VetAIData): Promise<void> {
  const db = requireDatabase()
  const operations: Array<() => Promise<unknown>> = []

  for (const name of clinicCollectionNames) {
    const previousRecords = previousData[name] as Array<{ id: string }>
    const records = data[name] as Array<{ id: string }>
    const previousById = new Map(previousRecords.map((record) => [record.id, record]))
    const currentById = new Map(records.map((record) => [record.id, record]))
    for (const record of records) {
      if (JSON.stringify(previousById.get(record.id)) !== JSON.stringify(record)) {
        operations.push(() => setDoc(doc(db, 'clinics', clinicId, name, record.id), record))
        if (name === 'products') operations.push(() => syncPublicStoreProduct(clinicId, record as Product))
      }
    }
    for (const previous of previousRecords) {
      if (!currentById.has(previous.id)) {
        operations.push(() => deleteDoc(doc(db, 'clinics', clinicId, name, previous.id)))
        if (name === 'products') operations.push(() => syncPublicStoreProduct(clinicId, { ...previous, published: false } as Product))
      }
    }
  }

  for (let offset = 0; offset < operations.length; offset += 80) {
    await Promise.all(operations.slice(offset, offset + 80).map((operation) => operation()))
  }
}

export const emptyClinicData = (): VetAIData => emptyData()
