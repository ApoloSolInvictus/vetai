import type { VetAIData } from './types'

const today = () => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Costa_Rica',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
  return `${values.year}-${values.month}-${values.day}`
}

export const dateOffset = (offset: number) => {
  const [year, month, day] = today().split('-').map(Number)
  const shifted = new Date(Date.UTC(year, month - 1, day + offset))
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`
}

export const initialData: VetAIData = {
  clients: [
    { id: 'c1', name: 'Ana Sofía Vargas', phone: '8888-2145', email: 'ana.vargas@example.com', identification: '1-0987-0654' },
    { id: 'c2', name: 'Carlos Méndez', phone: '8702-3341', email: 'c.mendez@example.com', identification: '1-1456-0789' },
    { id: 'c3', name: 'Finca Los Robles', phone: '8820-6612', email: 'finca.robles@example.com', identification: '3-101-445566' },
    { id: 'c4', name: 'Lucía Ramírez', phone: '8311-9007', email: 'lucia.r@example.com', identification: '1-1234-0567' },
    { id: 'c5', name: 'Refugio Alas y Patas', phone: '8881-3020', email: 'refugio@example.com', identification: '3-102-334455' },
  ],
  patients: [
    { id: 'p1', name: 'Nala', species: 'Perro', kind: 'individual', groupSize: 1, breed: 'Labrador', sex: 'Hembra', age: '4 años', weight: 24.2, unit: 'kg', clientId: 'c1', microchip: 'CR-98511200412', color: 'Dorada', lastVisit: dateOffset(-13), status: 'Activo' },
    { id: 'p2', name: 'Milo', species: 'Gato', kind: 'individual', groupSize: 1, breed: 'Doméstico de pelo corto', sex: 'Macho', age: '2 años', weight: 4.6, unit: 'kg', clientId: 'c2', microchip: 'CR-98511200770', color: 'Atigrado', lastVisit: dateOffset(-32), status: 'Seguimiento' },
    { id: 'p3', name: 'Lucero', species: 'Caballo', kind: 'individual', groupSize: 1, breed: 'Criollo', sex: 'Macho', age: '8 años', weight: 420, unit: 'kg', clientId: 'c3', microchip: 'CR-98511200891', color: 'Alazán', lastVisit: dateOffset(-44), status: 'Activo' },
    { id: 'p4', name: 'Kiwi', species: 'Ave', kind: 'individual', groupSize: 1, breed: 'Loro amazónico', sex: 'Hembra', age: '6 años', weight: 0.42, unit: 'kg', clientId: 'c5', microchip: '', color: 'Verde', lastVisit: dateOffset(-61), status: 'Activo' },
    { id: 'p5', name: 'Luna', species: 'Conejo', kind: 'individual', groupSize: 1, breed: 'Cabeza de león', sex: 'Hembra', age: '1 año', weight: 1.8, unit: 'kg', clientId: 'c4', microchip: '', color: 'Blanca', lastVisit: dateOffset(-76), status: 'Seguimiento' },
    { id: 'p6', name: 'Lote 04 · Terneras', species: 'Bovino', kind: 'group', groupSize: 12, breed: 'Jersey', sex: 'Mixto', age: '8–14 meses', weight: 165, unit: 'kg prom.', clientId: 'c3', microchip: '', color: 'Variado', lastVisit: dateOffset(-20), status: 'Activo' },
    { id: 'p7', name: 'Toto', species: 'Reptil', kind: 'individual', groupSize: 1, breed: 'Tortuga de orejas rojas', sex: 'Macho', age: '5 años', weight: 0.9, unit: 'kg', clientId: 'c4', microchip: '', color: 'Verde', lastVisit: dateOffset(-102), status: 'Activo' },
  ],
  appointments: [
    { id: 'a1', patientId: 'p1', clientId: 'c1', date: dateOffset(0), time: '08:30', service: 'Control y vacuna', vet: 'Dra. María Rojas', status: 'Confirmada' },
    { id: 'a2', patientId: 'p2', clientId: 'c2', date: dateOffset(0), time: '09:15', service: 'Consulta general', vet: 'Dr. Andrés Solís', status: 'En espera' },
    { id: 'a3', patientId: 'p3', clientId: 'c3', date: dateOffset(0), time: '10:00', service: 'Revisión equina', vet: 'Dra. María Rojas', status: 'Confirmada' },
    { id: 'a4', patientId: 'p4', clientId: 'c5', date: dateOffset(0), time: '11:30', service: 'Consulta de aves', vet: 'Dr. Andrés Solís', status: 'Confirmada' },
    { id: 'a5', patientId: 'p6', clientId: 'c3', date: dateOffset(1), time: '07:00', service: 'Vacunación de lote', vet: 'Dra. María Rojas', status: 'Confirmada' },
  ],
  notes: [
    { id: 'n1', patientId: 'p1', date: dateOffset(-13), vet: 'Dra. María Rojas', reason: 'Control anual', diagnosis: 'Paciente sana', note: 'Examen físico dentro de parámetros. Se recomienda control dental en seis meses.', weight: 24.2 },
    { id: 'n2', patientId: 'p2', date: dateOffset(-32), vet: 'Dr. Andrés Solís', reason: 'Prurito', diagnosis: 'Dermatitis leve', note: 'Se indica tratamiento tópico y revisión en tres semanas.', weight: 4.6 },
    { id: 'n3', patientId: 'p6', date: dateOffset(-20), vet: 'Dra. María Rojas', reason: 'Plan sanitario del lote', diagnosis: 'Control preventivo', note: 'Revisados 12 animales. Continuar protocolo y registrar lote biológico.', weight: 165 },
  ],
  prescriptions: [
    { id: 'rx1', patientId: 'p2', date: dateOffset(-32), vet: 'Dr. Andrés Solís', medication: 'Tratamiento tópico dermatológico', dosage: 'Aplicar una capa fina', route: 'Tópica', frequency: 'Cada 24 horas', duration: '7 días', instructions: 'Evitar que lama la zona. Revisión al finalizar el tratamiento.' },
    { id: 'rx2', patientId: 'p1', date: dateOffset(-180), vet: 'Dra. María Rojas', medication: 'Antiparasitario de amplio espectro', dosage: 'Según peso actual', route: 'Oral', frequency: 'Dosis única', duration: 'Repetir según protocolo', instructions: 'Confirmar peso antes de administrar.' },
  ],
  vaccines: [
    { id: 'v1', patientId: 'p1', name: 'Rabia', date: dateOffset(-350), due: dateOffset(15), lot: 'RB-24081' },
    { id: 'v2', patientId: 'p2', name: 'Triple felina', date: dateOffset(-330), due: dateOffset(4), lot: 'TF-11802' },
    { id: 'v3', patientId: 'p3', name: 'Influenza equina', date: dateOffset(-180), due: dateOffset(8), lot: 'IE-99241' },
    { id: 'v4', patientId: 'p6', name: 'Clostridiales · refuerzo', date: dateOffset(-170), due: dateOffset(-2), lot: 'CL-51031' },
    { id: 'v5', patientId: 'p4', name: 'Poliomavirus aviar', date: dateOffset(-340), due: dateOffset(27), lot: 'PA-41991' },
  ],
  products: [
    { id: 'i1', name: 'Vacuna antirrábica', category: 'Vacunas', sku: 'VAC-RAB-01', stock: 18, minimum: 8, price: 8500, ivaRate: 0, cabysCode: '', expires: dateOffset(150) },
    { id: 'i2', name: 'Triple felina', category: 'Vacunas', sku: 'VAC-FEL-03', stock: 6, minimum: 8, price: 12000, ivaRate: 0, cabysCode: '', expires: dateOffset(85) },
    { id: 'i3', name: 'Antiparasitario amplio espectro', category: 'Medicamentos', sku: 'MED-ANT-12', stock: 27, minimum: 10, price: 6400, ivaRate: 0, cabysCode: '', expires: dateOffset(280) },
    { id: 'i4', name: 'Alimento recuperación 1 kg', category: 'Alimentos', sku: 'ALI-REC-01', stock: 4, minimum: 6, price: 9200, ivaRate: 0, cabysCode: '', expires: dateOffset(220) },
    { id: 'i5', name: 'Jeringa 3 ml', category: 'Insumos', sku: 'INS-JER-03', stock: 65, minimum: 20, price: 250, ivaRate: 0, cabysCode: '', expires: '' },
  ],
  services: [
    { id: 's1', name: 'Consulta general', category: 'Consulta', description: 'Valoración veterinaria general', price: 18500, ivaRate: 0, cabysCode: '', professionalFee: 0, active: true },
    { id: 's2', name: 'Control y seguimiento', category: 'Control', description: 'Revisión de seguimiento', price: 12000, ivaRate: 0, cabysCode: '', professionalFee: 0, active: true },
  ],
  movements: [],
  invoices: [
    { id: 'f1', number: 'VT-000128', clientId: 'c1', patientId: 'p1', date: dateOffset(0), description: 'Consulta de control', amount: 18500, status: 'Pagada' },
    { id: 'f2', number: 'VT-000127', clientId: 'c3', patientId: 'p3', date: dateOffset(-1), description: 'Revisión equina', amount: 42000, status: 'Pendiente' },
    { id: 'f3', number: 'VT-000126', clientId: 'c4', patientId: 'p5', date: dateOffset(-2), description: 'Consulta y tratamiento', amount: 27600, status: 'Pagada' },
    { id: 'f4', number: 'VT-000125', clientId: 'c2', patientId: 'p2', date: dateOffset(-3), description: 'Vacuna triple felina', amount: 12000, status: 'Pagada' },
  ],
}

export const storageKey = 'vetai-mvp-v1'

export const emptyData = (): VetAIData => ({
  clients: [],
  patients: [],
  appointments: [],
  notes: [],
  prescriptions: [],
  vaccines: [],
  products: [],
  services: [],
  movements: [],
  invoices: [],
})

const seededIds = {
  clients: new Set(initialData.clients.map((item) => item.id)),
  patients: new Set(initialData.patients.map((item) => item.id)),
  appointments: new Set(initialData.appointments.map((item) => item.id)),
  notes: new Set(initialData.notes.map((item) => item.id)),
  prescriptions: new Set(initialData.prescriptions.map((item) => item.id)),
  vaccines: new Set(initialData.vaccines.map((item) => item.id)),
  products: new Set(initialData.products.map((item) => item.id)),
  services: new Set(initialData.services.map((item) => item.id)),
  movements: new Set(initialData.movements.map((item) => item.id)),
  invoices: new Set(initialData.invoices.map((item) => item.id)),
}

export const removeDemoSamples = (data: VetAIData): VetAIData => ({
  clients: data.clients.filter((item) => !seededIds.clients.has(item.id)),
  patients: data.patients.filter((item) => !seededIds.patients.has(item.id)),
  appointments: data.appointments.filter((item) => !seededIds.appointments.has(item.id) && !seededIds.clients.has(item.clientId) && !seededIds.patients.has(item.patientId)),
  notes: data.notes.filter((item) => !seededIds.notes.has(item.id) && !seededIds.patients.has(item.patientId)),
  prescriptions: data.prescriptions.filter((item) => !seededIds.prescriptions.has(item.id) && !seededIds.patients.has(item.patientId)),
  vaccines: data.vaccines.filter((item) => !seededIds.vaccines.has(item.id) && !seededIds.patients.has(item.patientId)),
  products: data.products.filter((item) => !seededIds.products.has(item.id)),
  services: data.services.filter((item) => !seededIds.services.has(item.id)),
  movements: data.movements.filter((item) => !seededIds.movements.has(item.id) && !seededIds.products.has(item.productId)),
  invoices: data.invoices.filter((item) => !seededIds.invoices.has(item.id) && !seededIds.clients.has(item.clientId) && !seededIds.patients.has(item.patientId) && !(item.productId && seededIds.products.has(item.productId))),
})

export const loadData = (key = storageKey, fallback: VetAIData = initialData): VetAIData => {
  try {
    const saved = localStorage.getItem(key)
    if (!saved) return fallback
    const parsed = JSON.parse(saved) as Partial<VetAIData>
    return { ...fallback, ...parsed, services: parsed.services ?? fallback.services, products: (parsed.products ?? fallback.products).map((product) => Object.assign({ ivaRate: 0, cabysCode: '' }, product)) }
  } catch {
    return fallback
  }
}
