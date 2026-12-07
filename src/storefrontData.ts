import {
  addDoc, collection, deleteDoc, doc, getDoc, getDocs, limit, query,
  serverTimestamp, setDoc, updateDoc, where,
} from 'firebase/firestore'
import { firebaseDb } from './firebase'
import type { OrganizationType } from './ClinicAccess'
import type { Product } from './types'

export type Storefront = {
  id: string
  storeName: string
  organizationType: OrganizationType
  active: boolean
}

export type StoreProduct = {
  id: string
  name: string
  category: string
  brand?: string
  presentation?: string
  species?: string
  unit?: string
  price: number
  ivaRate: number
  cabysCode?: string
  available: boolean
  published: true
}

export type StoreOrderItem = { productId: string; name: string; quantity: number }
export type StoreOrderStatus = 'requested' | 'accepted' | 'rejected' | 'fulfilled' | 'cancelled'
export type StoreOrder = {
  id: string
  storeId: string
  clientUid: string
  clientName: string
  clientEmail: string
  contact: string
  items: StoreOrderItem[]
  note: string
  status: StoreOrderStatus
  createdAt?: { toDate?: () => Date } | string
  updatedAt?: { toDate?: () => Date } | string
}

const database = () => {
  if (!firebaseDb) throw new Error('Firebase Firestore no está configurado.')
  return firebaseDb
}

export const orderStatusLabel: Record<StoreOrderStatus, string> = {
  requested: 'Pendiente de confirmación',
  accepted: 'Aceptado por la tienda',
  rejected: 'No disponible',
  fulfilled: 'Entregado / completado',
  cancelled: 'Cancelado',
}

export async function listActiveStorefronts(): Promise<Storefront[]> {
  const result = await getDocs(query(collection(database(), 'storefronts'), where('active', '==', true), limit(100)))
  return result.docs.map((item) => ({ id: item.id, ...item.data() } as Storefront))
    .sort((a, b) => a.storeName.localeCompare(b.storeName, 'es'))
}

export async function listStoreProducts(storeId: string): Promise<StoreProduct[]> {
  const result = await getDocs(query(collection(database(), 'storefronts', storeId, 'products'), where('published', '==', true), limit(500)))
  return result.docs.map((item) => ({ id: item.id, ...item.data() } as StoreProduct))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

export async function createStoreOrder(input: Omit<StoreOrder, 'id' | 'status' | 'createdAt'>): Promise<string> {
  const result = await addDoc(collection(database(), 'storeOrders'), {
    ...input,
    status: 'requested',
    createdAt: serverTimestamp(),
  })
  return result.id
}

export async function listClientStoreOrders(clientUid: string): Promise<StoreOrder[]> {
  const result = await getDocs(query(collection(database(), 'storeOrders'), where('clientUid', '==', clientUid), limit(100)))
  return result.docs.map((item) => ({ id: item.id, ...item.data() } as StoreOrder))
    .sort((a, b) => orderDate(b).getTime() - orderDate(a).getTime())
}

export async function listStoreOrders(storeId: string): Promise<StoreOrder[]> {
  const result = await getDocs(query(collection(database(), 'storeOrders'), where('storeId', '==', storeId), limit(100)))
  return result.docs.map((item) => ({ id: item.id, ...item.data() } as StoreOrder))
    .sort((a, b) => orderDate(b).getTime() - orderDate(a).getTime())
}

const orderDate = (order: StoreOrder) => {
  if (typeof order.createdAt === 'object' && order.createdAt?.toDate) return order.createdAt.toDate()
  const value = new Date(typeof order.createdAt === 'string' ? order.createdAt : 0)
  return Number.isNaN(value.getTime()) ? new Date(0) : value
}

export const displayOrderDate = (order: StoreOrder) => {
  const value = orderDate(order)
  return value.getTime() ? new Intl.DateTimeFormat('es-CR', { dateStyle: 'medium', timeStyle: 'short' }).format(value) : 'Fecha pendiente'
}

export async function updateStoreOrderStatus(orderId: string, status: StoreOrderStatus): Promise<void> {
  await updateDoc(doc(database(), 'storeOrders', orderId), { status, updatedAt: serverTimestamp() })
}

export async function cancelClientStoreOrder(orderId: string): Promise<void> {
  await updateStoreOrderStatus(orderId, 'cancelled')
}

export async function setStorefrontActive(storeId: string, storeName: string, organizationType: OrganizationType, active: boolean): Promise<void> {
  const db = database()
  const ref = doc(db, 'storefronts', storeId)
  const existing = await getDoc(ref)
  if (existing.exists()) {
    await updateDoc(ref, { storeName, active, updatedAt: serverTimestamp() })
  } else {
    await setDoc(ref, { storeName, organizationType, active, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
  }
}

export function publicStoreProduct(product: Product): StoreProduct {
  return {
    id: product.id,
    name: product.name,
    category: product.category || 'General',
    brand: product.brand || undefined,
    presentation: product.presentation || undefined,
    species: product.species || undefined,
    unit: product.unit || undefined,
    price: Math.max(0, Number(product.price) || 0),
    ivaRate: Math.min(100, Math.max(0, Number(product.ivaRate) || 0)),
    cabysCode: product.cabysCode || undefined,
    available: Number(product.stock) > 0,
    published: true,
  }
}

export async function syncPublicStoreProduct(storeId: string, product: Product): Promise<void> {
  const ref = doc(database(), 'storefronts', storeId, 'products', product.id)
  if (product.published) {
    const { id: _productId, ...safeProduct } = publicStoreProduct(product)
    await setDoc(ref, { ...safeProduct, updatedAt: serverTimestamp() })
  } else {
    await deleteDoc(ref)
  }
}
