export type Section =
  | 'dashboard'
  | 'agenda'
  | 'pacientes'
  | 'historial'
  | 'asistente'
  | 'vacunas'
  | 'inventario'
  | 'tienda'
  | 'pedidos'
  | 'facturacion'
  | 'reportes'
  | 'configuracion'

export type Client = {
  id: string
  name: string
  phone: string
  email: string
  identification: string
}

export type Patient = {
  id: string
  name: string
  species: string
  kind: 'individual' | 'group'
  groupSize: number
  breed: string
  sex: string
  age: string
  weight: number
  unit: string
  clientId: string
  microchip: string
  color: string
  lastVisit: string
  status: 'Activo' | 'Seguimiento' | 'Inactivo'
}

export type Appointment = {
  id: string
  patientId: string
  clientId: string
  date: string
  time: string
  service: string
  vet: string
  status: 'Confirmada' | 'En espera' | 'En consulta' | 'Completada' | 'Cancelada'
}

export type MedicalNote = {
  id: string
  patientId: string
  date: string
  vet: string
  reason: string
  diagnosis: string
  note: string
  weight: number
}

export type Prescription = {
  id: string
  patientId: string
  date: string
  vet: string
  medication: string
  dosage: string
  route: string
  frequency: string
  duration: string
  instructions: string
}

export type Vaccine = {
  id: string
  patientId: string
  name: string
  date: string
  due: string
  lot: string
}

export type Product = {
  id: string
  name: string
  category: string
  sku: string
  stock: number
  minimum: number
  price: number
  ivaRate: number
  cabysCode: string
  expires: string
  brand?: string
  presentation?: string
  species?: string
  unit?: string
  cost?: number
  supplier?: string
  lot?: string
  requiresPrescription?: boolean
  refrigerated?: boolean
  /** Explicit opt-in to show a sanitized card in the public storefront. */
  published?: boolean
}

export type Service = {
  id: string
  name: string
  category: string
  description: string
  price: number
  ivaRate: number
  cabysCode: string
  professionalFee: number
  active: boolean
}

export type InventoryMovement = {
  id: string
  productId: string
  date: string
  kind: 'Entrada' | 'Salida' | 'Venta'
  quantity: number
  reason: string
}

export type Invoice = {
  id: string
  number: string
  clientId: string
  patientId: string
  date: string
  description: string
  amount: number
  status: 'Pagada' | 'Pendiente' | 'Anulada'
  fiscalStatus?: 'Borrador interno'
  lines?: InvoiceLine[]
  subtotal?: number
  taxTotal?: number
  professionalFeeTotal?: number
  productId?: string
  quantity?: number
}

export type InvoiceLine = {
  itemType: 'service' | 'product'
  itemId: string
  description: string
  cabysCode: string
  quantity: number
  unitPrice: number
  ivaRate: number
  subtotal: number
  taxAmount: number
  professionalFee: number
}

export type VetAIData = {
  clients: Client[]
  patients: Patient[]
  appointments: Appointment[]
  notes: MedicalNote[]
  prescriptions: Prescription[]
  vaccines: Vaccine[]
  products: Product[]
  services: Service[]
  movements: InventoryMovement[]
  invoices: Invoice[]
}
