import { onAuthStateChanged, signOut, type User } from 'firebase/auth'
import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore'
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { dateOffset, emptyData, initialData, loadData, removeDemoSamples, storageKey } from './data'
import { hasClinicRecords, readClinicData, syncClinicData } from './firestoreData'
import AssistantChat from './AssistantChat'
import Login, { pendingClinicInviteKey, pendingRegistrationRouteKey, type AccountPath } from './Login'
import ClinicAccess, { type ClinicMembership, type OrganizationType } from './ClinicAccess'
import ClinicTeam from './ClinicTeam'
import ProductImport from './ProductImport'
import ClientPortal from './ClientPortal'
import StorefrontAdmin from './StorefrontAdmin'
import StoreOrders from './StoreOrders'
import { readApiJson } from './api'
import { firebaseAuth, firebaseDb, firebaseReady } from './firebase'
import type { Appointment, Client, InventoryMovement, Invoice, InvoiceLine, MedicalNote, Patient, Prescription, Product, Section, Service, Vaccine, VetAIData } from './types'

const navItems: { id: Section; label: string; icon: string; group: string }[] = [
  { id: 'dashboard', label: 'Inicio', icon: 'home', group: 'CLÍNICA' },
  { id: 'agenda', label: 'Agenda', icon: 'calendar', group: 'CLÍNICA' },
  { id: 'pacientes', label: 'Clientes y pacientes', icon: 'paw', group: 'CLÍNICA' },
  { id: 'historial', label: 'Historia clínica', icon: 'clipboard', group: 'CLÍNICA' },
  { id: 'asistente', label: 'Chat veterinario', icon: 'chat', group: 'CLÍNICA' },
  { id: 'vacunas', label: 'Vacunas y controles', icon: 'syringe', group: 'GESTIÓN' },
  { id: 'inventario', label: 'Inventario', icon: 'box', group: 'GESTIÓN' },
  { id: 'tienda', label: 'Tienda en línea', icon: 'box', group: 'GESTIÓN' },
  { id: 'pedidos', label: 'Pedidos', icon: 'receipt', group: 'GESTIÓN' },
  { id: 'facturacion', label: 'Facturación', icon: 'receipt', group: 'GESTIÓN' },
  { id: 'reportes', label: 'Reportes', icon: 'chart', group: 'ADMINISTRACIÓN' },
  { id: 'configuracion', label: 'Configuración', icon: 'settings', group: 'ADMINISTRACIÓN' },
]

const titles: Record<Section, { title: string; subtitle: string }> = {
  dashboard: { title: 'Buenos días, María', subtitle: 'Aquí tienes el resumen de tu clínica para hoy.' },
  agenda: { title: 'Agenda', subtitle: 'Organiza las citas y el flujo de atención.' },
  pacientes: { title: 'Clientes y pacientes', subtitle: 'La información de cada responsable y sus animales.' },
  historial: { title: 'Historia clínica', subtitle: 'Consultas, tratamientos y antecedentes por paciente.' },
  asistente: { title: 'Chat veterinario', subtitle: 'Orientación general para responsables y profesionales.' },
  vacunas: { title: 'Vacunas y controles', subtitle: 'Prevención a tiempo para cada especie.' },
  inventario: { title: 'Inventario', subtitle: 'Medicamentos, vacunas, insumos y productos.' },
  tienda: { title: 'Tienda en línea', subtitle: 'Publica un catálogo seguro para tus clientes.' },
  pedidos: { title: 'Pedidos', subtitle: 'Revisa solicitudes de clientes y confirma disponibilidad.' },
  facturacion: { title: 'Facturación', subtitle: 'Servicios, impuestos, honorarios y cuentas de la clínica.' },
  reportes: { title: 'Reportes', subtitle: 'Una mirada rápida a la actividad de la clínica.' },
  configuracion: { title: 'Configuración', subtitle: 'Preferencias de la clínica y gestión de los datos.' },
}

const speciesEmoji: Record<string, string> = {
  Perro: '🐕', Gato: '🐈', Caballo: '🐎', Ave: '🦜', Conejo: '🐇', Bovino: '🐄', Reptil: '🐢',
  'Pequeño mamífero': '🐹', 'Fauna silvestre': '🦥', Otro: '🐾',
}

const currency = (amount: number) => new Intl.NumberFormat('es-CR', {
  style: 'currency', currency: 'CRC', maximumFractionDigits: 0,
}).format(amount)
const currencyExact = (amount: number) => new Intl.NumberFormat('es-CR', {
  style: 'currency', currency: 'CRC', minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format(amount)
const roundMoney = (amount: number) => Math.round((amount + Number.EPSILON) * 100) / 100

const dateLabel = (date: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) => {
  if (!date) return '—'
  return new Intl.DateTimeFormat('es-CR', { ...options, timeZone: 'America/Costa_Rica' }).format(new Date(`${date}T12:00:00-06:00`))
}

const longDate = () => new Intl.DateTimeFormat('es-CR', {
  weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Costa_Rica',
}).format(new Date())

const todayCR = () => dateOffset(0)
const newId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 9)}`
const clientName = (clients: Client[], id: string) => clients.find((client) => client.id === id)?.name ?? 'Responsable sin asignar'
const getPatient = (patients: Patient[], id: string) => patients.find((patient) => patient.id === id)
const getPatientName = (patients: Patient[], id: string) => getPatient(patients, id)?.name ?? 'Paciente eliminado'

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true as const }
  const shapes: Record<string, ReactNode> = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    paw: <><path d="M12 12c-3 0-6 3-6 6a3 3 0 0 0 3 3c1.2 0 1.8-.7 3-.7s1.8.7 3 .7a3 3 0 0 0 3-3c0-3-3-6-6-6Z" /><ellipse cx="5" cy="9" rx="2" ry="2.7" /><ellipse cx="10" cy="5" rx="2" ry="2.7" /><ellipse cx="16" cy="5" rx="2" ry="2.7" /><ellipse cx="20" cy="9" rx="2" ry="2.7" /></>,
    clipboard: <><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3h6v1M8 10h8M8 14h8M8 18h5" /></>,
    chat: <><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6.5A7.5 7.5 0 1 1 20 11.5Z" /><path d="M8 11h.01M12 11h.01M16 11h.01" /></>,
    syringe: <><path d="m4 20 9-9M14 5l5 5M12 7l5 5M7 14l3 3M3 21l3-1-2-2-1 3ZM17 3l4 4" /><path d="m14 5 2-2 5 5-2 2" /></>,
    box: <><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 8 9 5 9-5M3 8v9l9 5 9-5V8M12 13v9" /></>,
    receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" /><path d="M9 8h6M9 12h6M9 16h3" /></>,
    chart: <><path d="M4 19V5M4 19h17" /><path d="m7 15 4-4 3 2 6-7" /><path d="M17 6h3v3" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.2 1.9-1.8 3.1-2.2-.5a7.7 7.7 0 0 1-1.7 1L14.6 23h-3.4l-.4-2.4a7.7 7.7 0 0 1-1.7-1l-2.2.5-1.8-3.1 1.2-1.9a7.7 7.7 0 0 1 0-2.1l-1.2-1.9 1.8-3.1 2.2.5a7.7 7.7 0 0 1 1.7-1L11.2 5h3.4l.4 2.4a7.7 7.7 0 0 1 1.7 1l2.2-.5 1.8 3.1-1.2 1.9a7.7 7.7 0 0 1-.1 2.1Z" transform="translate(0 -2) scale(.92)" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    bell: <><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    close: <><path d="m6 6 12 12M18 6 6 18" /></>,
    chevron: <><path d="m9 18 6-6-6-6" /></>,
    check: <><path d="m5 12 4 4L19 6" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    download: <><path d="M12 3v12m-5-5 5 5 5-5M5 19h14" /></>,
    print: <><path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><path d="M7 14h10v7H7z" /><path d="M17 11h.01" /></>,
    more: <><circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="12" cy="12" r="1" fill="currentColor" /><circle cx="19" cy="12" r="1" fill="currentColor" /></>,
    alert: <><path d="M12 3 2.8 20h18.4L12 3Z" /><path d="M12 9v4m0 3h.01" /></>,
    currency: <><path d="M17.5 7.5a5 5 0 0 0-3.5-1.4c-3.3 0-5.5 2.7-5.5 5.9s2.2 5.8 5.5 5.8a5 5 0 0 0 3.5-1.4M6 10h8M6 14h8" /></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
  }
  return <svg {...common}>{shapes[name] ?? shapes.paw}</svg>
}

function Avatar({ name, species, small = false }: { name: string; species?: string; small?: boolean }) {
  return <span className={`avatar ${small ? 'avatar-small' : ''}`} aria-hidden="true">{species ? speciesEmoji[species] ?? '🐾' : name.split(' ').map((word) => word[0]).slice(0, 2).join('').toUpperCase()}</span>
}

function Button({ children, variant = 'primary', onClick, icon, type = 'button', className = '', disabled = false }: {
  children: ReactNode; variant?: 'primary' | 'secondary' | 'ghost' | 'outline'; onClick?: () => void; icon?: string; type?: 'button' | 'submit'; className?: string; disabled?: boolean
}) {
  return <button type={type} className={`button button-${variant} ${className}`} onClick={onClick} disabled={disabled}>{icon && <Icon name={icon} size={16} />}{children}</button>
}

function Status({ children }: { children: string }) {
  const style = children.toLowerCase().replaceAll(' ', '-')
  return <span className={`status status-${style}`}>{children}</span>
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return <div className="empty-state"><span className="empty-icon"><Icon name="paw" size={22} /></span><strong>{title}</strong><p>{text}</p></div>
}

function Field({ label, name, type = 'text', required = false, placeholder = '', defaultValue, min, step, children, wide = false }: {
  label: string; name: string; type?: string; required?: boolean; placeholder?: string; defaultValue?: string | number; min?: string; step?: string; children?: ReactNode; wide?: boolean
}) {
  return <label className={`form-field ${wide ? 'field-wide' : ''}`}><span>{label}{required && <b className="required"> *</b>}</span>{children ?? <input name={name} type={type} required={required} placeholder={placeholder} defaultValue={defaultValue} min={min} step={step} />}</label>
}

function SelectField({ label, name, options, defaultValue, required = false, wide = false }: { label: string; name: string; options: { value: string; label: string }[]; defaultValue?: string; required?: boolean; wide?: boolean }) {
  return <Field label={label} name={name} required={required} wide={wide}><select name={name} defaultValue={defaultValue} required={required}>{options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></Field>
}

function Modal({ kind, data, close, submit }: { kind: string; data: VetAIData; close: () => void; submit: (event: FormEvent<HTMLFormElement>) => void }) {
  const [invoiceItems, setInvoiceItems] = useState([{ key: '', quantity: 1 }])
  const labels: Record<string, string> = {
    client: 'Nuevo cliente', patient: 'Registrar paciente', appointment: 'Agendar cita', note: 'Nueva consulta', prescription: 'Nueva receta',
    vaccine: 'Registrar vacuna o control', product: 'Agregar al inventario', service: 'Agregar servicio al catálogo', invoice: 'Crear factura interna', stock: 'Ajustar existencias',
  }
  const patients = data.patients.map((patient) => ({ value: patient.id, label: `${patient.name} · ${patient.species}` }))
  const clients = data.clients.map((client) => ({ value: client.id, label: client.name }))
  const catalogItems = [
    ...data.services.filter((service) => service.active).map((service) => ({ key: `service:${service.id}`, name: service.name, price: service.price, ivaRate: service.ivaRate, fee: service.professionalFee, cabysCode: service.cabysCode, itemType: 'service' as const })),
    ...data.products.map((product) => ({ key: `product:${product.id}`, name: product.name, price: product.price, ivaRate: product.ivaRate ?? 0, fee: 0, cabysCode: product.cabysCode ?? '', itemType: 'product' as const })),
  ]
  const invoiceEstimate = invoiceItems.reduce((total, line) => {
    const item = catalogItems.find((catalogItem) => catalogItem.key === line.key)
    if (!item) return total
    const subtotal = item.price * line.quantity
    return { subtotal: total.subtotal + subtotal, tax: total.tax + roundMoney(subtotal * item.ivaRate / 100), fees: total.fees + item.fee * line.quantity }
  }, { subtotal: 0, tax: 0, fees: 0 })
  const today = todayCR()
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) close() }}>
    <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className="modal-head"><div><span className="eyebrow">OPEN VET · CLÍNICA</span><h2 id="modal-title">{labels[kind] ?? 'Nuevo registro'}</h2></div><button className="icon-button" onClick={close} aria-label="Cerrar"><Icon name="close" /></button></div>
      <form onSubmit={submit}>
        <div className="form-grid">
          {kind === 'client' && <>
            <Field label="Nombre o razón social" name="name" required placeholder="Nombre completo" wide />
            <Field label="Teléfono" name="phone" required placeholder="8888-0000" />
            <Field label="Identificación" name="identification" placeholder="Cédula física o jurídica" />
            <Field label="Correo electrónico" name="email" type="email" placeholder="correo@ejemplo.com" wide />
          </>}
          {kind === 'patient' && <>
            <Field label="Nombre o código" name="name" required placeholder="Ej. Nala o Lote 04" />
            <SelectField label="Especie" name="species" required options={['Perro', 'Gato', 'Caballo', 'Bovino', 'Ave', 'Conejo', 'Reptil', 'Pequeño mamífero', 'Fauna silvestre', 'Otro'].map((value) => ({ value, label: value }))} />
            <SelectField label="Tipo de registro" name="kind" options={[{ value: 'individual', label: 'Animal individual' }, { value: 'group', label: 'Grupo o lote' }]} />
            <Field label="Cantidad del grupo" name="groupSize" type="number" min="1" defaultValue="1" />
            <Field label="Raza o variedad" name="breed" placeholder="Si se conoce" />
            <SelectField label="Sexo" name="sex" options={['Hembra', 'Macho', 'Mixto', 'Desconocido'].map((value) => ({ value, label: value }))} />
            <Field label="Edad" name="age" placeholder="Ej. 4 años" />
            <Field label="Peso promedio" name="weight" type="number" min="0" step="0.01" placeholder="0" />
            <SelectField label="Unidad" name="unit" options={[{ value: 'kg', label: 'kg' }, { value: 'g', label: 'g' }, { value: 'kg prom.', label: 'kg promedio' }, { value: 'lb', label: 'lb' }]} />
            <SelectField label="Responsable" name="clientId" required options={clients} />
            <Field label="Identificación / microchip" name="microchip" placeholder="Opcional" />
            <Field label="Color / señas" name="color" placeholder="Opcional" />
          </>}
          {kind === 'appointment' && <>
            <SelectField label="Paciente" name="patientId" required options={patients} wide />
            <Field label="Fecha" name="date" type="date" required defaultValue={today} />
            <Field label="Hora" name="time" type="time" required defaultValue="09:00" />
            <Field label="Servicio o motivo" name="service" required placeholder="Consulta general" />
            <SelectField label="Profesional" name="vet" options={[{ value: 'Dra. María Rojas', label: 'Dra. María Rojas' }, { value: 'Dr. Andrés Solís', label: 'Dr. Andrés Solís' }, { value: 'Otro profesional', label: 'Otro profesional' }]} />
          </>}
          {kind === 'note' && <>
            <SelectField label="Paciente" name="patientId" required options={patients} wide />
            <Field label="Motivo de consulta" name="reason" required placeholder="Motivo principal" />
            <Field label="Diagnóstico o impresión" name="diagnosis" placeholder="Pendiente de confirmar" />
            <Field label="Peso" name="weight" type="number" min="0" step="0.01" placeholder="kg" />
            <Field label="Profesional" name="vet" defaultValue="Dra. María Rojas" />
            <Field label="Notas clínicas" name="note" placeholder="Examen, indicaciones y plan de seguimiento" wide />
          </>}
          {kind === 'prescription' && <>
            <SelectField label="Paciente" name="patientId" required options={patients} wide />
            <Field label="Medicamento o tratamiento" name="medication" required placeholder="Nombre" wide />
            <Field label="Dosis indicada" name="dosage" required placeholder="Dosis y unidad" />
            <SelectField label="Vía" name="route" options={['Oral', 'Tópica', 'Oftálmica', 'Ótica', 'Inyectable', 'Otra'].map((value) => ({ value, label: value }))} />
            <Field label="Frecuencia" name="frequency" required placeholder="Ej. Cada 12 horas" />
            <Field label="Duración" name="duration" required placeholder="Ej. 5 días" />
            <Field label="Profesional que aprueba" name="vet" defaultValue="Dra. María Rojas" />
            <Field label="Indicaciones" name="instructions" placeholder="Precauciones e instrucciones para el responsable" wide />
          </>}
          {kind === 'vaccine' && <>
            <SelectField label="Paciente o grupo" name="patientId" required options={patients} wide />
            <Field label="Vacuna o control" name="name" required placeholder="Nombre del biológico o control" />
            <Field label="Fecha aplicada" name="date" type="date" required defaultValue={today} />
            <Field label="Próxima fecha" name="due" type="date" required defaultValue={dateOffset(365)} />
            <Field label="Lote" name="lot" placeholder="Número de lote" />
          </>}
          {kind === 'product' && <>
            <Field label="Nombre del producto" name="name" required placeholder="Nombre" wide />
            <SelectField label="Categoría" name="category" options={['Mascotas', 'Alimentos', 'Medicamentos', 'Vacunas', 'Ganado', 'Equinos', 'Aves', 'Finca y agricultura', 'Herramientas', 'Insumos', 'Otros'].map((value) => ({ value, label: value }))} />
            <Field label="Código" name="sku" placeholder="SKU" />
            <Field label="Existencias" name="stock" type="number" min="0" required defaultValue="0" />
            <Field label="Mínimo de alerta" name="minimum" type="number" min="0" defaultValue="5" />
            <Field label="Precio base antes de IVA (₡)" name="price" type="number" min="0" required defaultValue="0" />
            <Field label="IVA configurado (%)" name="ivaRate" type="number" min="0" step="0.01" required />
            <Field label="Código CAByS" name="cabysCode" placeholder="Código del servicio/producto" />
            <Field label="Vencimiento" name="expires" type="date" />
          </>}
          {kind === 'service' && <>
            <Field label="Nombre del servicio" name="name" required placeholder="Ej. Consulta general" wide />
            <Field label="Categoría" name="category" placeholder="Consulta, cirugía, control..." />
            <Field label="Precio antes de IVA (₡)" name="price" type="number" min="0" required defaultValue="0" />
            <Field label="IVA configurado (%)" name="ivaRate" type="number" min="0" step="0.01" required />
            <Field label="Honorario incluido en el precio (₡)" name="professionalFee" type="number" min="0" required defaultValue="0" />
            <Field label="Código CAByS" name="cabysCode" placeholder="Código oficial del servicio" />
            <Field label="Descripción" name="description" placeholder="Detalle que aparecerá en la cuenta" wide />
            <p className="billing-form-note field-wide">El honorario se registra como distribución interna incluida en el precio; no se suma por segunda vez. Verifica IVA y CAByS con tu contador antes de emitir.</p>
          </>}
          {kind === 'stock' && <>
            <SelectField label="Producto" name="productId" required options={data.products.map((product) => ({ value: product.id, label: `${product.name} · ${product.stock} disponibles` }))} wide />
            <SelectField label="Movimiento" name="movement" options={[{ value: 'Entrada', label: 'Entrada / reposición' }, { value: 'Salida', label: 'Salida / merma' }]} />
            <Field label="Cantidad" name="quantity" type="number" min="1" required defaultValue="1" />
            <Field label="Motivo" name="reason" placeholder="Compra, ajuste, merma..." wide />
          </>}
          {kind === 'invoice' && <>
            <SelectField label="Paciente" name="patientId" required options={patients} wide />
            <div className="form-field field-wide invoice-lines-field"><span>Servicios y productos</span>{invoiceItems.map((line, index) => <div className="invoice-line-inputs" key={index}>
              <select name={`itemKey_${index}`} required aria-label={`Servicio o producto ${index + 1}`} value={line.key} onChange={(event) => setInvoiceItems((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, key: event.target.value } : item))}>
                <option value="">Selecciona del catálogo…</option>
                {catalogItems.map((item) => <option key={item.key} value={item.key}>{item.name} · {currency(item.price)} + IVA {item.ivaRate}%</option>)}
              </select>
              <input name={`itemQuantity_${index}`} type="number" min="1" step="1" value={line.quantity || ''} aria-label={`Cantidad ${index + 1}`} onChange={(event) => setInvoiceItems((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: Number(event.target.value) || 0 } : item))} />
              {invoiceItems.length > 1 && <button type="button" className="invoice-line-remove" aria-label="Quitar línea" onClick={() => setInvoiceItems((items) => items.filter((_, itemIndex) => itemIndex !== index))}>×</button>}
            </div>)}
              <Button variant="outline" icon="plus" onClick={() => setInvoiceItems((items) => [...items, { key: '', quantity: 1 }])}>Agregar línea</Button>
            </div>
            <div className="invoice-estimate field-wide"><span>Subtotal <strong>{currencyExact(invoiceEstimate.subtotal)}</strong></span><span>IVA configurado <strong>{currencyExact(invoiceEstimate.tax)}</strong></span><span>Total <strong>{currencyExact(invoiceEstimate.subtotal + invoiceEstimate.tax)}</strong></span><small>Honorarios incluidos (informativo): {currency(invoiceEstimate.fees)}. Borrador interno; aún no se envía a Hacienda.</small></div>
            <SelectField label="Estado de pago" name="status" options={[{ value: 'Pagada', label: 'Pagada' }, { value: 'Pendiente', label: 'Pendiente' }]} />
          </>}
        </div>
        <div className="modal-footer"><Button variant="ghost" onClick={close}>Cancelar</Button><Button type="submit" icon="check">Guardar</Button></div>
      </form>
    </section>
  </div>
}

type Session = { uid: string; clinicId: string; email: string | null; displayName: string | null; isDemo: boolean; clinicName: string; role: 'owner' | 'member'; organizationType: OrganizationType }

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null)
  const [demoMode, setDemoMode] = useState(false)
  const [activeClinic, setActiveClinic] = useState(() => localStorage.getItem('vetai-active-clinic') ?? '')
  const [authLoading, setAuthLoading] = useState(Boolean(firebaseReady))
  const [memberships, setMemberships] = useState<ClinicMembership[]>([])
  const [accountPath, setAccountPath] = useState<AccountPath | null>(null)
  const [accountDisplayName, setAccountDisplayName] = useState('')
  const [membershipLoading, setMembershipLoading] = useState(Boolean(firebaseReady))
  const [membershipError, setMembershipError] = useState('')
  const [membershipRetry, setMembershipRetry] = useState(0)
  const [activeClinicId, setActiveClinicId] = useState('')
  const [pendingInvite, setPendingInvite] = useState<{ clinicId: string; code: string } | null>(null)
  const [loginNotice, setLoginNotice] = useState('')

  useEffect(() => {
    if (!firebaseAuth) {
      setAuthLoading(false)
      return
    }
    return onAuthStateChanged(firebaseAuth, (user) => {
      setFirebaseUser(user)
      if (user) setDemoMode(false)
      setAccountPath(null)
      setMembershipError('')
      setMembershipLoading(Boolean(user))
      if (!user) {
        setMemberships([])
        setAccountDisplayName('')
        setActiveClinicId('')
        setLoginNotice('')
      }
      setAuthLoading(false)
    })
  }, [])

  useEffect(() => {
    if (!firebaseUser) {
      setMembershipLoading(false)
      return
    }
    let cancelled = false
    setMembershipLoading(true)
    setMembershipError('')
    const resolveAccount = async () => {
      try {
        const token = await firebaseUser.getIdToken()
        let joinedMembership: ClinicMembership | null = null
        let inviteError = ''
        let inviteCode = ''
        let registrationRoute: AccountPath | null = null
        try {
          const stagedRoute = sessionStorage.getItem(pendingRegistrationRouteKey)
          if (stagedRoute === 'client' || stagedRoute === 'clinic' || stagedRoute === 'store' || stagedRoute === 'join') registrationRoute = stagedRoute
          sessionStorage.removeItem(pendingRegistrationRouteKey)
          if (registrationRoute === 'join') inviteCode = sessionStorage.getItem(pendingClinicInviteKey)?.trim() ?? ''
        } catch { /* Continue without staged registration details. */ }

        if (inviteCode) {
          try {
            const joinResponse = await fetch('/api/clinics', {
              method: 'POST',
              headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'join', joinCode: inviteCode }),
            })
            const joinPayload = await readApiJson<{ membership?: ClinicMembership }>(joinResponse)
            if (!joinPayload.membership) throw new Error('No se pudo validar el código de invitación.')
            joinedMembership = joinPayload.membership
          } catch (error) {
            inviteError = error instanceof Error ? error.message : 'El código de invitación no es válido o ya fue renovado.'
          } finally {
            try { sessionStorage.removeItem(pendingClinicInviteKey) } catch { /* Nothing else depends on browser storage. */ }
          }
        }

        if (!firebaseDb) throw new Error('Firebase Firestore no está configurado.')
        const accountRef = doc(firebaseDb, 'users', firebaseUser.uid)
        const [accountSnapshot, indexSnapshot] = await Promise.all([
          getDoc(accountRef),
          getDocs(collection(firebaseDb, 'users', firebaseUser.uid, 'clinics')),
        ])
        if (cancelled) return
        const account = accountSnapshot.data()
        const nextMemberships: ClinicMembership[] = indexSnapshot.docs.map((item) => {
          const record = item.data()
          return {
            clinicId: item.id,
            clinicName: typeof record.clinicName === 'string' ? record.clinicName : 'Organización Open Vet',
            role: record.role === 'owner' ? 'owner' : 'member',
            organizationType: record.organizationType === 'store' ? 'store' : 'clinic',
          }
        })
        if (joinedMembership && !nextMemberships.some((membership) => membership.clinicId === joinedMembership?.clinicId)) nextMemberships.push(joinedMembership)
        setMemberships(nextMemberships)
        setAccountDisplayName((typeof account?.displayName === 'string' && account.displayName) || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Cliente Open Vet')
        const savedClinicId = localStorage.getItem(`vetai-active-clinic-${firebaseUser.uid}`) || ''
        const selected = (joinedMembership && nextMemberships.find((membership) => membership.clinicId === joinedMembership?.clinicId))
          || nextMemberships.find((membership) => membership.clinicId === savedClinicId)
          || nextMemberships[0]
        setActiveClinicId(selected?.clinicId || '')

        if (selected) setAccountPath(selected.organizationType === 'store' ? 'store' : 'clinic')
        else if (account?.accountType === 'store' || account?.accountType === 'clinic') setAccountPath(account.accountType)
        else if (account?.accountType === 'client') setAccountPath('client')
        else if (registrationRoute === 'store' || registrationRoute === 'clinic') setAccountPath(registrationRoute)
        else {
          if (!accountSnapshot.exists() && registrationRoute !== 'join') {
            await setDoc(accountRef, {
              accountType: 'client',
              displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Cliente Open Vet',
              email: firebaseUser.email || '',
              updatedAt: serverTimestamp(),
            })
          }
          setAccountPath('client')
        }
        setLoginNotice(inviteError && nextMemberships.length > 0 ? `No se pudo usar el código de invitación: ${inviteError}` : '')
        if (inviteError && nextMemberships.length === 0) setMembershipError(`No se pudo aceptar la invitación: ${inviteError}`)
      } catch (error) {
        if (cancelled) return
        setMembershipError(error instanceof Error ? error.message : 'No se pudo identificar el espacio asociado a esta cuenta.')
      } finally {
        if (!cancelled) setMembershipLoading(false)
      }
    }
    void resolveAccount()
    return () => { cancelled = true }
  }, [firebaseUser?.uid, membershipRetry])

  const selectDemoClinic = (clinic: string) => {
    setActiveClinic(clinic)
    try { localStorage.setItem('vetai-active-clinic', clinic) } catch { /* The selection still applies for this session. */ }
  }

  const activeMembership = memberships.find((membership) => membership.clinicId === activeClinicId)
  const session: Session | null = demoMode
    ? { uid: 'demo', clinicId: 'demo', email: 'demo@vetai.test', displayName: 'Demo Open Vet', isDemo: true, clinicName: activeClinic || 'Clínica Open Vet', role: 'owner', organizationType: 'clinic' }
    : firebaseUser && activeMembership ? { uid: firebaseUser.uid, clinicId: activeMembership.clinicId, email: firebaseUser.email, displayName: firebaseUser.displayName, isDemo: false, clinicName: activeMembership.clinicName, role: activeMembership.role, organizationType: activeMembership.organizationType ?? 'clinic' } : null

  const logout = async () => {
    if (session?.isDemo) setDemoMode(false)
    else if (firebaseAuth) await signOut(firebaseAuth)
  }

  const selectMembership = (clinicId: string) => {
    setActiveClinicId(clinicId)
    if (firebaseUser) {
      try { localStorage.setItem(`vetai-active-clinic-${firebaseUser.uid}`, clinicId) } catch { /* Selection still applies until reload. */ }
    }
  }

  const connectMembership = (membership: ClinicMembership, inviteCode?: string) => {
    if (inviteCode) setPendingInvite({ clinicId: membership.clinicId, code: inviteCode })
    setLoginNotice('')
    selectMembership(membership.clinicId)
    setMembershipLoading(true)
    setMembershipRetry((attempt) => attempt + 1)
  }

  if (authLoading) return <div className="auth-loading"><div className="loading-mark">🐾</div><span>Preparando Open Vet…</span></div>
  if (!firebaseUser && !demoMode) return <Login initialClinic={activeClinic} onDemo={(clinic) => { selectDemoClinic(clinic); setDemoMode(true) }} />
  if (firebaseUser && membershipLoading) return <div className="auth-loading"><div className="loading-mark">🐾</div><span>Identificando el espacio asociado a tu cuenta…</span></div>
  if (firebaseUser && membershipError) return <div className="auth-loading"><div className="loading-mark">🐾</div><h2>No se pudo cargar tu acceso</h2><p>{membershipError}</p><div className="cloud-loading-actions"><Button onClick={() => setMembershipRetry((attempt) => attempt + 1)}>Reintentar</Button><Button variant="ghost" onClick={() => { void logout() }}>Cerrar sesión</Button></div></div>
  if (firebaseUser && accountPath === 'client') return <ClientPortal user={firebaseUser} displayName={accountDisplayName} onLogout={logout} />
  if (firebaseUser && memberships.length === 0 && (accountPath === 'clinic' || accountPath === 'store')) return <ClinicAccess user={firebaseUser} initialMode={accountPath === 'store' ? 'store' : 'clinic'} initialClinicName={accountPath === 'store' ? 'El Colono' : activeClinic || `${firebaseUser.displayName || 'Mi'} Clínica`} onConnected={connectMembership} onLogout={logout} />
  if (!session) return <div className="auth-loading"><div className="loading-mark">🐾</div><span>Preparando el espacio de clínica…</span></div>
  return <ClinicApp key={`${session.uid}-${session.clinicId}`} session={session} memberships={session.isDemo ? [] : memberships} initialInviteCode={pendingInvite?.clinicId === session.clinicId ? pendingInvite.code : ''} initialNotice={loginNotice} onSelectClinic={selectMembership} logout={logout} />
}

function ClinicApp({ session, memberships, initialInviteCode, initialNotice, onSelectClinic, logout }: { session: Session; memberships: ClinicMembership[]; initialInviteCode: string; initialNotice: string; onSelectClinic: (clinicId: string) => void; logout: () => void | Promise<void> }) {
  const clinicKey = session.clinicName.toLocaleLowerCase('es-CR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'clinica'
  const clinicInitials = session.clinicName.split(/\s+/).map((word) => word[0]).slice(0, 2).join('').toUpperCase()
  const visibleNavItems = session.organizationType === 'store'
    ? navItems.filter((item) => ['dashboard', 'inventario', 'tienda', 'pedidos', 'configuracion'].includes(item.id))
    : navItems
  const userStorageKey = `${storageKey}-${clinicKey}-${session.uid}`
  const profileName = session.displayName || session.email?.split('@')[0] || 'Veterinario'
  const profileInitials = profileName.split(/\s+/).map((word) => word[0]).slice(0, 2).join('').toUpperCase()
  const [data, setData] = useState<VetAIData>(() => {
    const savedData = loadData(userStorageKey, session.isDemo ? initialData : emptyData())
    return session.isDemo ? savedData : removeDemoSamples(savedData)
  })
  const [cloudLoaded, setCloudLoaded] = useState(session.isDemo)
  const [cloudLoadError, setCloudLoadError] = useState('')
  const [cloudStatus, setCloudStatus] = useState<'ready' | 'saving' | 'error'>('ready')
  const [cloudRetry, setCloudRetry] = useState(0)
  const lastSyncedData = useRef<VetAIData>(emptyData())
  const cloudSaveQueue = useRef<Promise<void>>(Promise.resolve())
  const [section, setSection] = useState<Section>(session.organizationType === 'store' ? 'tienda' : 'dashboard')
  const [modal, setModal] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [mobileNav, setMobileNav] = useState(false)
  const [notice, setNotice] = useState(initialNotice)
  const noticeIsWarning = Boolean(initialNotice && notice === initialNotice)

  useEffect(() => {
    if (session.isDemo) return
    let cancelled = false
    setCloudLoaded(false)
    setCloudLoadError('')
    const localData = removeDemoSamples(loadData(userStorageKey, emptyData()))
    readClinicData(session.clinicId).then(async (cloudData) => {
      const hasCloudData = hasClinicRecords(cloudData)
      const shouldMigrateLocal = !hasCloudData && session.role === 'owner' && hasClinicRecords(localData)
      const loadedData = hasCloudData ? cloudData : shouldMigrateLocal ? localData : emptyData()
      if (shouldMigrateLocal) await syncClinicData(session.clinicId, emptyData(), localData)
      if (cancelled) return
      lastSyncedData.current = loadedData
      setData(loadedData)
      if (shouldMigrateLocal) try { localStorage.removeItem(userStorageKey) } catch { /* The cloud copy is authoritative after migration. */ }
      setCloudStatus('ready')
      setCloudLoaded(true)
    }).catch(() => {
      if (cancelled) return
      setCloudLoadError('No se pudo abrir la base de datos de la clínica. Revisa que Firestore esté creado y que las reglas de seguridad estén publicadas.')
    })
    return () => { cancelled = true }
  }, [session.uid, session.clinicId, session.role, session.isDemo, userStorageKey, cloudRetry])

  useEffect(() => {
    if (!session.isDemo) return
    try { localStorage.setItem(userStorageKey, JSON.stringify(data)) } catch { setNotice('No se pudieron guardar los cambios en este navegador.') }
  }, [data, session.isDemo, userStorageKey])

  useEffect(() => {
    if (session.isDemo || !cloudLoaded) return
    const snapshot = data
    const timer = window.setTimeout(() => {
      setCloudStatus('saving')
      const queuedSave = cloudSaveQueue.current.catch(() => undefined).then(async () => {
        await syncClinicData(session.clinicId, lastSyncedData.current, snapshot)
        lastSyncedData.current = snapshot
        setCloudLoadError('')
        setCloudStatus('ready')
      }).catch(() => {
        setCloudLoadError('No se pudieron sincronizar los cambios. Comprueba tu conexión y vuelve a intentar guardar.')
        setCloudStatus('error')
      })
      cloudSaveQueue.current = queuedSave
    }, 350)
    return () => window.clearTimeout(timer)
  }, [data, session.uid, session.clinicId, session.isDemo, cloudLoaded])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 3200)
    return () => window.clearTimeout(timer)
  }, [notice])

  const today = todayCR()
  const current = section === 'dashboard'
    ? { ...titles[section], title: `Buenos días, ${profileName.split(' ')[0]}` }
    : titles[section]
  const todaysAppointments = useMemo(() => data.appointments.filter((item) => item.date === today).sort((a, b) => a.time.localeCompare(b.time)), [data.appointments, today])
  const upcomingVaccines = useMemo(() => data.vaccines.filter((vaccine) => vaccine.due >= today).sort((a, b) => a.due.localeCompare(b.due)), [data.vaccines, today])
  const lowStock = data.products.filter((product) => product.stock <= product.minimum)
  const dueVaccines = data.vaccines.filter((vaccine) => vaccine.due >= today && vaccine.due <= dateOffset(14)).length

  const openModal = (kind: string) => setModal(kind)
  const addRecord = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<string, string>
    let next = data
    if (modal === 'client') {
      const client: Client = { id: newId('c'), name: values.name, phone: values.phone, email: values.email, identification: values.identification }
      next = { ...data, clients: [client, ...data.clients] }
    }
    if (modal === 'patient') {
      const patient: Patient = {
        id: newId('p'), name: values.name, species: values.species, kind: values.kind as Patient['kind'],
        groupSize: Math.max(1, Number(values.groupSize) || 1), breed: values.breed, sex: values.sex, age: values.age,
        weight: Number(values.weight) || 0, unit: values.unit, clientId: values.clientId, microchip: values.microchip,
        color: values.color, lastVisit: today, status: 'Activo',
      }
      next = { ...data, patients: [patient, ...data.patients] }
    }
    if (modal === 'appointment') {
      const patient = getPatient(data.patients, values.patientId)
      if (!patient) return
      const appointment: Appointment = {
        id: newId('a'), patientId: patient.id, clientId: patient.clientId, date: values.date, time: values.time,
        service: values.service, vet: values.vet, status: 'Confirmada',
      }
      next = { ...data, appointments: [...data.appointments, appointment] }
    }
    if (modal === 'note') {
      const note: MedicalNote = {
        id: newId('n'), patientId: values.patientId, date: today, vet: values.vet, reason: values.reason,
        diagnosis: values.diagnosis, note: values.note, weight: Number(values.weight) || 0,
      }
      next = {
        ...data,
        notes: [note, ...data.notes],
        patients: data.patients.map((patient) => patient.id === note.patientId ? { ...patient, lastVisit: today, weight: note.weight || patient.weight } : patient),
      }
    }
    if (modal === 'prescription') {
      const prescription: Prescription = {
        id: newId('rx'), patientId: values.patientId, date: today, vet: values.vet, medication: values.medication,
        dosage: values.dosage, route: values.route, frequency: values.frequency, duration: values.duration, instructions: values.instructions,
      }
      next = { ...data, prescriptions: [prescription, ...data.prescriptions] }
    }
    if (modal === 'vaccine') {
      const vaccine: Vaccine = { id: newId('v'), patientId: values.patientId, name: values.name, date: values.date, due: values.due, lot: values.lot }
      next = { ...data, vaccines: [vaccine, ...data.vaccines] }
    }
    if (modal === 'product') {
      const ivaRate = Number(values.ivaRate)
      if (ivaRate < 0 || ivaRate > 100) { setNotice('El IVA debe estar entre 0% y 100%.'); return }
      const product: Product = {
        id: newId('i'), name: values.name, category: values.category, sku: values.sku, stock: Number(values.stock) || 0,
        minimum: Number(values.minimum) || 0, price: Number(values.price) || 0, ivaRate, cabysCode: values.cabysCode, expires: values.expires,
        published: session.organizationType === 'store',
      }
      next = { ...data, products: [product, ...data.products] }
    }
    if (modal === 'service') {
      const ivaRate = Number(values.ivaRate)
      const price = Number(values.price) || 0
      const professionalFee = Number(values.professionalFee) || 0
      if (ivaRate < 0 || ivaRate > 100) { setNotice('El IVA debe estar entre 0% y 100%.'); return }
      if (professionalFee > price) { setNotice('El honorario incluido no puede superar el precio del servicio.'); return }
      const service: Service = {
        id: newId('s'), name: values.name, category: values.category, description: values.description, price,
        ivaRate, cabysCode: values.cabysCode, professionalFee, active: true,
      }
      next = { ...data, services: [service, ...data.services] }
    }
    if (modal === 'stock') {
      const quantity = Math.max(1, Number(values.quantity) || 1)
      const current = data.products.find((product) => product.id === values.productId)
      if (!current) return
      if (values.movement === 'Salida' && quantity > current.stock) {
        setNotice('La salida supera las existencias disponibles.')
        return
      }
      const movement: InventoryMovement = {
        id: newId('m'), productId: current.id, date: today, kind: values.movement as InventoryMovement['kind'],
        quantity, reason: values.reason || (values.movement === 'Entrada' ? 'Reposición' : 'Ajuste de salida'),
      }
      next = {
        ...data,
        movements: [movement, ...data.movements],
        products: data.products.map((product) => product.id === current.id
          ? { ...product, stock: product.stock + (values.movement === 'Entrada' ? quantity : -quantity) }
          : product),
      }
    }
    if (modal === 'invoice') {
      const patient = getPatient(data.patients, values.patientId)
      if (!patient) return
      const lines: InvoiceLine[] = []
      let index = 0
      while (values[`itemKey_${index}`] !== undefined) {
        const [itemType, itemId] = values[`itemKey_${index}`].split(':')
        const quantity = Math.max(1, Number(values[`itemQuantity_${index}`]) || 1)
        const service = itemType === 'service' ? data.services.find((item) => item.id === itemId && item.active) : undefined
        const product = itemType === 'product' ? data.products.find((item) => item.id === itemId) : undefined
        const item = service ?? product
        if (!item) { setNotice('Selecciona cada servicio o producto desde el catálogo.'); return }
        if (product && product.stock < quantity) { setNotice(`Existencias insuficientes para ${product.name}.`); return }
        const unitPrice = item.price
        const ivaRate = item.ivaRate ?? 0
        const subtotal = unitPrice * quantity
        lines.push({
          itemType: service ? 'service' : 'product', itemId, description: service?.description || item.name,
          cabysCode: item.cabysCode ?? '', quantity, unitPrice, ivaRate, subtotal,
          taxAmount: roundMoney(subtotal * ivaRate / 100), professionalFee: service ? service.professionalFee * quantity : 0,
        })
        index += 1
      }
      if (!lines.length) { setNotice('Agrega al menos un servicio o producto.'); return }
      const subtotal = lines.reduce((sum, line) => sum + line.subtotal, 0)
      const taxTotal = roundMoney(lines.reduce((sum, line) => sum + line.taxAmount, 0))
      const professionalFeeTotal = lines.reduce((sum, line) => sum + line.professionalFee, 0)
      const invoiceNumber = `VT-${String(128 + data.invoices.length).padStart(6, '0')}`
      const invoice: Invoice = {
        id: newId('f'), number: invoiceNumber, clientId: patient.clientId, patientId: patient.id, date: today,
        description: lines.map((line) => line.description).join(', '), amount: roundMoney(subtotal + taxTotal),
        status: values.status as Invoice['status'], fiscalStatus: 'Borrador interno', lines, subtotal, taxTotal, professionalFeeTotal,
      }
      const soldProducts = lines.filter((line) => line.itemType === 'product')
      next = {
        ...data,
        invoices: [invoice, ...data.invoices],
        movements: [...soldProducts.map((line) => ({ id: newId('m'), productId: line.itemId, date: today, kind: 'Venta' as const, quantity: line.quantity, reason: invoice.number })), ...data.movements],
        products: data.products.map((product) => {
          const soldQuantity = soldProducts.filter((line) => line.itemId === product.id).reduce((sum, line) => sum + line.quantity, 0)
          return soldQuantity ? { ...product, stock: product.stock - soldQuantity } : product
        }),
      }
    }
    setData(next)
    setModal(null)
    setNotice('Registro guardado.')
  }

  const importProducts = (items: Omit<Product, 'id'>[]) => {
    const imported = items.map((product) => ({ ...product, published: product.published ?? session.organizationType === 'store', id: newId('i') }))
    const importedMovements: InventoryMovement[] = imported.filter((product) => product.stock > 0).map((product) => ({
      id: newId('m'), productId: product.id, date: todayCR(), kind: 'Entrada', quantity: product.stock, reason: 'Carga inicial CSV/Excel',
    }))
    setData({ ...data, products: [...imported, ...data.products], movements: [...importedMovements, ...data.movements] })
    setNotice(`Se importaron ${imported.length} productos. Las existencias iniciales quedaron como entradas de inventario.`)
  }

  const setAppointmentStatus = (id: string, status: Appointment['status']) => {
    setData({ ...data, appointments: data.appointments.map((item) => item.id === id ? { ...item, status } : item) })
    setNotice(status === 'Completada' ? 'Cita marcada como completada.' : 'Estado de cita actualizado.')
  }

  const markInvoicePaid = (id: string) => {
    setData({ ...data, invoices: data.invoices.map((invoice) => invoice.id === id ? { ...invoice, status: 'Pagada' } : invoice) })
    setNotice('Pago registrado.')
  }

  const toggleService = (id: string) => {
    setData({ ...data, services: data.services.map((service) => service.id === id ? { ...service, active: !service.active } : service) })
    setNotice('Estado del servicio actualizado.')
  }

  const toggleProductPublication = (id: string) => {
    setData({ ...data, products: data.products.map((product) => product.id === id ? { ...product, published: !product.published } : product) })
    setNotice('La publicación del producto se actualizará en el catálogo de clientes.')
  }

  const exportBackup = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `open-vet-respaldo-${today}.json`
    anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setNotice('Respaldo descargado.')
  }

  const resetDemo = () => {
    if (!session.isDemo) return
    if (!window.confirm('¿Restaurar los datos de ejemplo? Se perderán los cambios guardados en este navegador.')) return
    setData(initialData)
    setNotice('Datos de demostración restaurados.')
  }

  const searchMatches = (text: string) => text.toLocaleLowerCase('es-CR').includes(search.trim().toLocaleLowerCase('es-CR'))
  const showHeaderAction = section !== 'reportes' && section !== 'configuracion' && section !== 'asistente' && section !== 'tienda' && section !== 'pedidos'
  const primaryAction = section === 'agenda' ? 'appointment' : section === 'pacientes' ? 'patient' : section === 'historial' ? 'note' : section === 'vacunas' ? 'vaccine' : section === 'inventario' ? 'product' : section === 'facturacion' ? 'invoice' : 'patient'
  const primaryLabel = section === 'agenda' ? 'Nueva cita' : section === 'vacunas' ? 'Registrar vacuna' : section === 'inventario' ? 'Agregar producto' : section === 'facturacion' ? 'Nueva factura' : section === 'historial' ? 'Nueva consulta' : 'Nuevo paciente'

  if (!session.isDemo && !cloudLoaded) return <div className="auth-loading cloud-loading"><div className="loading-mark">🐾</div><h2>{cloudLoadError ? 'No se pudo cargar tu clínica' : 'Sincronizando tu clínica…'}</h2><p>{cloudLoadError || 'Estamos cargando los registros protegidos de Firestore.'}</p>{cloudLoadError && <div className="cloud-loading-actions"><Button onClick={() => setCloudRetry((attempt) => attempt + 1)}>Reintentar</Button><Button variant="ghost" onClick={() => { void logout() }}>Cerrar sesión</Button></div>}</div>

  const nav = <>
    <div className="brand"><div className="brand-mark"><Icon name="paw" size={23} /></div><div><strong>Open Vet</strong><span>GESTIÓN VETERINARIA</span></div><button className="icon-button mobile-close" onClick={() => setMobileNav(false)} aria-label="Cerrar menú"><Icon name="close" /></button></div>
    <div className="clinic-switcher"><div className="clinic-avatar">{clinicInitials}</div><div className="clinic-switcher-copy"><strong>{session.clinicName}</strong><span>{session.isDemo ? 'Modo demostración' : session.organizationType === 'store' ? 'Cuenta de tienda' : session.role === 'owner' ? 'Clínica compartida' : 'Miembro de clínica'}</span></div>{memberships.length > 1 ? <select aria-label="Cambiar clínica" value={session.clinicId} onChange={(event) => onSelectClinic(event.target.value)}>{memberships.map((membership) => <option key={membership.clinicId} value={membership.clinicId}>{membership.clinicName}</option>)}</select> : <span className="switch-chevron">⌄</span>}</div>
    <nav className="side-nav" aria-label="Navegación principal">
      {['CLÍNICA', 'GESTIÓN', 'ADMINISTRACIÓN'].map((group) => <div key={group} className="nav-group"><span className="nav-heading">{group}</span>{visibleNavItems.filter((item) => item.group === group).map((item) => <button key={item.id} onClick={() => { setSection(item.id); setMobileNav(false); setSearch('') }} className={`nav-item ${section === item.id ? 'nav-active' : ''}`}><Icon name={item.icon} /><span>{item.label}</span>{item.id === 'vacunas' && dueVaccines > 0 && <b className="nav-count">{dueVaccines}</b>}</button>)}</div>)}
    </nav>
    <div className="sidebar-bottom"><div className="sidebar-help"><span className="help-spark">✦</span><div><strong>¿Necesitas ayuda?</strong><span>Centro de soporte Open Vet</span></div><Icon name="chevron" size={15} /></div><div className="profile-row"><div className="profile-avatar">{profileInitials}</div><div className="profile-copy"><strong>{profileName}</strong><span>{session.isDemo ? 'Demo · datos locales' : session.email}</span></div><button className="icon-button profile-menu" aria-label="Abrir configuración" onClick={() => setSection('configuracion')}><Icon name="settings" size={15} /></button><button className="icon-button profile-menu" aria-label="Cerrar sesión" onClick={() => { void logout() }}><Icon name="logout" size={15} /></button></div></div>
  </>

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>{nav}</aside>
    {mobileNav && <button className="mobile-scrim" aria-label="Cerrar menú" onClick={() => setMobileNav(false)} />}
    <main className="main-area">
      <header className="topbar"><button className="icon-button mobile-menu" onClick={() => setMobileNav(true)} aria-label="Abrir menú"><Icon name="menu" /></button><div className="breadcrumbs"><span>Open Vet</span><Icon name="chevron" size={13} /><strong>{current.title}</strong></div><div className="topbar-actions"><label className="global-search"><Icon name="search" size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar paciente o cliente..." aria-label="Buscar" /></label><button className="icon-button notification-button" aria-label="Ver vacunas pendientes" onClick={() => setSection('vacunas')}><Icon name="bell" /><i /></button><span className="topbar-divider" /><div className="topbar-user"><div className="topbar-avatar">{profileInitials}</div><span>{profileName}</span><span className="switch-chevron">⌄</span></div></div></header>
      <div className="content-wrap">
        <div className="page-heading"><div><div className="date-kicker">{section === 'dashboard' ? longDate() : `${session.clinicName} · COSTA RICA`}</div><h1>{current.title}</h1><p>{current.subtitle}</p></div>{showHeaderAction && <div className="page-actions">{section === 'dashboard' && <Button variant="secondary" icon="calendar" onClick={() => setSection('agenda')}>Ver agenda</Button>}<Button icon="plus" onClick={() => openModal(primaryAction)}>{primaryLabel}</Button></div>}</div>
        <div className={`demo-banner ${session.isDemo ? '' : cloudStatus === 'error' ? 'cloud-banner-error' : 'cloud-banner-ready'}`}><span className="demo-dot" /><div><strong>{session.isDemo ? 'Entorno de demostración' : cloudStatus === 'saving' ? 'Guardando cambios…' : cloudStatus === 'error' ? 'Revisa la sincronización' : 'Datos sincronizados'}</strong><span>{session.isDemo ? 'Los datos de ejemplo viven en este navegador. No se emiten comprobantes electrónicos ante Hacienda.' : cloudStatus === 'error' ? cloudLoadError : 'Los registros se guardan en Firestore y los comparten los miembros autorizados de esta clínica. Las facturas siguen siendo borradores internos.'}</span></div><button className="banner-link" onClick={() => setSection('configuracion')}>Ver detalles <Icon name="chevron" size={13} /></button></div>
        {section === 'dashboard' && <Dashboard data={data} today={today} appointments={todaysAppointments} vaccines={upcomingVaccines} lowStock={lowStock} go={setSection} add={openModal} />}
        {section === 'agenda' && <Agenda data={data} search={search} setStatus={setAppointmentStatus} add={openModal} />}
        {section === 'pacientes' && <Patients data={data} searchMatches={searchMatches} add={openModal} />}
        {section === 'historial' && <Records data={data} searchMatches={searchMatches} add={openModal} />}
        {section === 'asistente' && <AssistantChat />}
        {section === 'vacunas' && <Vaccines data={data} searchMatches={searchMatches} add={openModal} />}
        {section === 'inventario' && <Inventory data={data} searchMatches={searchMatches} add={openModal} onImportProducts={importProducts} />}
        {section === 'tienda' && <StorefrontAdmin storeId={session.clinicId} storeName={session.clinicName} organizationType={session.organizationType} role={session.role} products={data.products} onToggleProduct={toggleProductPublication} />}
        {section === 'pedidos' && <StoreOrders storeId={session.clinicId} isDemo={session.isDemo} />}
        {section === 'facturacion' && <Billing data={data} searchMatches={searchMatches} add={openModal} paid={markInvoicePaid} toggleService={toggleService} />}
        {section === 'reportes' && <><Reports data={data} /><AssistantDemo data={data} /></>}
        {section === 'configuracion' && <Settings clinicId={session.clinicId} role={session.role} clinicName={session.clinicName} organizationType={session.organizationType} isDemo={session.isDemo} initialInviteCode={initialInviteCode} exportBackup={exportBackup} resetDemo={resetDemo} />}
        <footer className="app-footer"><span>Open Vet · MVP 0.1</span><span>{session.clinicName} <i>·</i> CRC (₡)</span></footer>
      </div>
    </main>
    {modal && <Modal kind={modal} data={data} close={() => setModal(null)} submit={addRecord} />}
    {notice && <div className={`toast ${noticeIsWarning ? 'toast-warning' : ''}`} role={noticeIsWarning ? 'alert' : 'status'}><span className="toast-check"><Icon name={noticeIsWarning ? 'alert' : 'check'} size={15} /></span>{notice}</div>}
  </div>
}

function Dashboard({ data, today, appointments, vaccines, lowStock, go, add }: {
  data: VetAIData; today: string; appointments: Appointment[]; vaccines: Vaccine[]; lowStock: Product[]; go: (section: Section) => void; add: (kind: string) => void
}) {
  const active = data.patients.filter((patient) => patient.status !== 'Inactivo').length
  const monthInvoices = data.invoices.filter((invoice) => invoice.date.slice(0, 7) === today.slice(0, 7) && invoice.status !== 'Anulada')
  const revenue = monthInvoices.reduce((sum, invoice) => sum + invoice.amount, 0)
  const pending = data.invoices.filter((invoice) => invoice.status === 'Pendiente').reduce((sum, invoice) => sum + invoice.amount, 0)
  const completed = appointments.filter((item) => item.status === 'Completada').length
  return <>
    <section className="stats-grid">
      <Stat icon="calendar" label="Citas de hoy" value={String(appointments.length).padStart(2, '0')} note={`${completed} completadas`} tone="mint" />
      <Stat icon="paw" label="Pacientes activos" value={String(active).padStart(2, '0')} note="de todas las especies" tone="lavender" />
      <Stat icon="currency" label="Ingresos del mes" value={currency(revenue)} note={`${monthInvoices.length} cuentas registradas`} tone="peach" />
      <Stat icon="syringe" label="Controles próximos" value={String(vaccines.filter((vaccine) => vaccine.due <= dateOffset(14)).length).padStart(2, '0')} note="en los próximos 14 días" tone="blue" />
    </section>
    <div className="dashboard-grid">
      <section className="panel appointments-panel"><div className="panel-heading"><div><span className="eyebrow">HOY · {dateLabel(today, { day: 'numeric', month: 'long' })}</span><h2>Agenda del día</h2></div><button className="text-link" onClick={() => go('agenda')}>Ver agenda <Icon name="chevron" size={14} /></button></div>
        <div className="appointment-list">{appointments.slice(0, 5).map((appointment) => {
          const patient = getPatient(data.patients, appointment.patientId)
          return <div className="appointment-row" key={appointment.id}><div className="appointment-time"><strong>{appointment.time}</strong><span>{appointment.time < '12:00' ? 'a. m.' : 'p. m.'}</span></div><div className="timeline-marker"><i /></div><Avatar name={patient?.name ?? 'P'} species={patient?.species} small /><div className="appointment-info"><strong>{patient?.name ?? 'Paciente'}</strong><span>{appointment.service} <i>·</i> {clientName(data.clients, appointment.clientId)}</span></div><Status>{appointment.status}</Status><button className="row-more" aria-label={`Opciones para ${patient?.name}`} onClick={() => go('agenda')}><Icon name="more" /></button></div>
        })}{appointments.length === 0 && <EmptyState title="Sin citas para hoy" text="Cuando agendes una cita aparecerá aquí." />}</div>
        <button className="add-appointment" onClick={() => add('appointment')}><Icon name="plus" size={16} /> Agendar nueva cita</button>
      </section>
      <section className="panel quick-panel"><div className="panel-heading"><div><span className="eyebrow">ACCESO RÁPIDO</span><h2>¿Qué necesitas hacer?</h2></div></div><div className="quick-actions"><QuickAction icon="paw" tone="mint" title="Registrar paciente" text="Nueva ficha de animal" onClick={() => add('patient')} /><QuickAction icon="clipboard" tone="lavender" title="Nueva consulta" text="Dejar nota clínica" onClick={() => add('note')} /><QuickAction icon="syringe" tone="peach" title="Registrar vacuna" text="Aplicación o refuerzo" onClick={() => add('vaccine')} /><QuickAction icon="receipt" tone="blue" title="Registrar cobro" text="Servicio o producto" onClick={() => add('invoice')} /></div></section>
      <section className="panel vaccine-panel"><div className="panel-heading"><div><span className="eyebrow">PREVENCIÓN</span><h2>Próximos controles</h2></div><button className="text-link" onClick={() => go('vacunas')}>Ver todos <Icon name="chevron" size={14} /></button></div><div className="compact-list">{vaccines.slice(0, 4).map((vaccine) => <div className="compact-row" key={vaccine.id}><Avatar name={getPatientName(data.patients, vaccine.patientId)} species={getPatient(data.patients, vaccine.patientId)?.species} small /><div className="compact-info"><strong>{vaccine.name}</strong><span>{getPatientName(data.patients, vaccine.patientId)}</span></div><span className={`due-date ${vaccine.due < today ? 'due-over' : ''}`}>{vaccine.due < today ? 'Vencida' : dateLabel(vaccine.due)}</span></div>)}{vaccines.length === 0 && <EmptyState title="Todo al día" text="No hay controles próximos registrados." />}</div></section>
      <section className="panel summary-panel"><div className="panel-heading"><div><span className="eyebrow">RESUMEN FINANCIERO</span><h2>Este mes</h2></div><span className="summary-icon"><Icon name="chart" size={17} /></span></div><div className="summary-amount">{currency(revenue)}</div><div className="summary-caption">Ingresos registrados</div><div className="mini-chart" aria-label="Resumen semanal de ingresos"><i style={{ height: '36%' }} /><i style={{ height: '56%' }} /><i style={{ height: '46%' }} /><i style={{ height: '72%' }} /><i style={{ height: '61%' }} /><i style={{ height: '88%' }} /><i style={{ height: '77%' }} /><i style={{ height: '100%' }} /></div><div className="summary-foot"><span><i className="legend-dot" />Ingresos</span><span>Saldo pendiente <strong>{currency(pending)}</strong></span></div></section>
      {lowStock.length > 0 && <section className="stock-alert"><span className="alert-icon"><Icon name="alert" size={18} /></span><div><strong>{lowStock.length} productos necesitan revisión</strong><span>{lowStock.slice(0, 2).map((product) => product.name).join(' · ')}{lowStock.length > 2 ? ` · +${lowStock.length - 2} más` : ''}</span></div><button className="text-link" onClick={() => go('inventario')}>Revisar stock <Icon name="chevron" size={14} /></button></section>}
    </div>
  </>
}

function Stat({ icon, label, value, note, tone }: { icon: string; label: string; value: string; note: string; tone: string }) {
  return <div className="stat-card"><div className={`stat-icon tone-${tone}`}><Icon name={icon} size={18} /></div><span className="stat-label">{label}</span><strong className="stat-value">{value}</strong><span className="stat-note">{note}</span></div>
}

function QuickAction({ icon, tone, title, text, onClick }: { icon: string; tone: string; title: string; text: string; onClick: () => void }) {
  return <button className="quick-action" onClick={onClick}><span className={`quick-icon tone-${tone}`}><Icon name={icon} size={18} /></span><span><strong>{title}</strong><small>{text}</small></span><Icon name="chevron" size={15} /></button>
}

function Toolbar({ count, label, add, button, icon = 'plus' }: { count: number; label: string; add: () => void; button: string; icon?: string }) {
  return <div className="table-toolbar"><div className="table-count">{count} {label}</div><div className="toolbar-actions"><Button icon={icon} onClick={add}>{button}</Button></div></div>
}

function Agenda({ data, search, setStatus, add }: { data: VetAIData; search: string; setStatus: (id: string, status: Appointment['status']) => void; add: (kind: string) => void }) {
  const [selectedDate, setSelectedDate] = useState(todayCR())
  const list = data.appointments.filter((appointment) => appointment.date === selectedDate).filter((appointment) => search.toLowerCase() === '' || `${getPatientName(data.patients, appointment.patientId)} ${appointment.service} ${clientName(data.clients, appointment.clientId)}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => a.time.localeCompare(b.time))
  const changeDate = (offset: number) => setSelectedDate((date) => {
    const [year, month, day] = date.split('-').map(Number)
    const next = new Date(Date.UTC(year, month - 1, day + offset))
    return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`
  })
  return <section className="panel table-panel"><div className="agenda-datebar"><div className="date-navigation"><button className="icon-button" onClick={() => changeDate(-1)} aria-label="Día anterior">‹</button><button className="agenda-date" onClick={() => setSelectedDate(todayCR())}>{selectedDate === todayCR() ? 'Hoy' : dateLabel(selectedDate, { weekday: 'long', day: 'numeric', month: 'long' })}<span>{dateLabel(selectedDate, { weekday: 'long', day: 'numeric', month: 'long' })}</span></button><button className="icon-button" onClick={() => changeDate(1)} aria-label="Día siguiente">›</button></div><span className="eyebrow">VISTA DIARIA</span></div><Toolbar count={list.length} label={list.length === 1 ? 'cita' : 'citas'} add={() => add('appointment')} button="Nueva cita" /><div className="table-scroll"><table><thead><tr><th>HORA</th><th>PACIENTE</th><th>CLIENTE</th><th>SERVICIO</th><th>PROFESIONAL</th><th>ESTADO</th><th></th></tr></thead><tbody>{list.map((appointment) => { const patient = getPatient(data.patients, appointment.patientId); return <tr key={appointment.id}><td><strong className="time-cell">{appointment.time}</strong></td><td><div className="person-cell"><Avatar name={patient?.name ?? 'P'} species={patient?.species} small /><div><strong>{patient?.name ?? 'Paciente'}</strong><span>{patient?.species}{patient?.kind === 'group' ? ` · grupo de ${patient.groupSize}` : ''}</span></div></div></td><td>{clientName(data.clients, appointment.clientId)}</td><td>{appointment.service}</td><td>{appointment.vet}</td><td><Status>{appointment.status}</Status></td><td>{appointment.status !== 'Completada' && appointment.status !== 'Cancelada' && <button className="small-action" onClick={() => setStatus(appointment.id, 'Completada')}>Completar</button>}</td></tr> })}</tbody></table>{list.length === 0 && <EmptyState title="No hay citas para este día" text="Agenda una cita nueva o elige otra fecha." />}</div></section>
}

function Patients({ data, searchMatches, add }: { data: VetAIData; searchMatches: (text: string) => boolean; add: (kind: string) => void }) {
  const [tab, setTab] = useState<'patients' | 'clients'>('patients')
  const patients = data.patients.filter((patient) => searchMatches(`${patient.name} ${patient.species} ${patient.breed} ${clientName(data.clients, patient.clientId)} ${patient.microchip}`))
  const clients = data.clients.filter((client) => searchMatches(`${client.name} ${client.phone} ${client.email} ${client.identification}`))
  return <section className="panel table-panel"><div className="subtabs"><button className={tab === 'patients' ? 'subtab-active' : ''} onClick={() => setTab('patients')}>Pacientes <span>{data.patients.length}</span></button><button className={tab === 'clients' ? 'subtab-active' : ''} onClick={() => setTab('clients')}>Clientes <span>{data.clients.length}</span></button></div>{tab === 'patients' ? <><Toolbar count={patients.length} label="pacientes" add={() => add('patient')} button="Nuevo paciente" /><div className="table-scroll"><table><thead><tr><th>PACIENTE</th><th>ESPECIE</th><th>RESPONSABLE</th><th>IDENTIFICACIÓN</th><th>ÚLTIMA VISITA</th><th>ESTADO</th><th></th></tr></thead><tbody>{patients.map((patient) => <tr key={patient.id}><td><div className="person-cell"><Avatar name={patient.name} species={patient.species} small /><div><strong>{patient.name}</strong><span>{patient.breed || (patient.kind === 'group' ? `Grupo de ${patient.groupSize}` : 'Raza no indicada')}</span></div></div></td><td><span className="species-pill">{patient.species}</span>{patient.kind === 'group' && <small className="group-size"> · {patient.groupSize} animales</small>}</td><td>{clientName(data.clients, patient.clientId)}</td><td className="muted-cell">{patient.microchip || '—'}</td><td>{dateLabel(patient.lastVisit)}</td><td><Status>{patient.status}</Status></td><td><button className="row-more" onClick={() => add('note')} aria-label="Nueva consulta"><Icon name="more" /></button></td></tr>)}</tbody></table>{patients.length === 0 && <EmptyState title="No encontramos pacientes" text="Prueba otra búsqueda o registra un paciente." />}</div></> : <><Toolbar count={clients.length} label="clientes" add={() => add('client')} button="Nuevo cliente" /><div className="table-scroll"><table><thead><tr><th>CLIENTE / RESPONSABLE</th><th>TELÉFONO</th><th>CORREO</th><th>IDENTIFICACIÓN</th><th>PACIENTES</th></tr></thead><tbody>{clients.map((client) => { const count = data.patients.filter((patient) => patient.clientId === client.id).length; return <tr key={client.id}><td><div className="person-cell"><Avatar name={client.name} small /><strong>{client.name}</strong></div></td><td>{client.phone}</td><td>{client.email || '—'}</td><td className="muted-cell">{client.identification || '—'}</td><td><span className="count-chip">{count}</span></td></tr> })}</tbody></table>{clients.length === 0 && <EmptyState title="No encontramos clientes" text="Prueba otra búsqueda o registra un cliente." />}</div></>}</section>
}

function Records({ data, searchMatches, add }: { data: VetAIData; searchMatches: (text: string) => boolean; add: (kind: string) => void }) {
  const notes = data.notes.filter((note) => searchMatches(`${getPatientName(data.patients, note.patientId)} ${note.reason} ${note.diagnosis} ${note.vet}`))
  const prescriptions = data.prescriptions.filter((prescription) => searchMatches(`${getPatientName(data.patients, prescription.patientId)} ${prescription.medication} ${prescription.vet}`))
  const entries = [
    ...notes.map((item) => ({ type: 'note' as const, date: item.date, id: item.id, item })),
    ...prescriptions.map((item) => ({ type: 'prescription' as const, date: item.date, id: item.id, item })),
  ].sort((a, b) => b.date.localeCompare(a.date))
  return <section className="panel table-panel">
    <div className="table-toolbar"><div className="table-count">{notes.length} consultas · {prescriptions.length} recetas</div><div className="toolbar-actions"><Button variant="outline" icon="clipboard" onClick={() => add('prescription')}>Nueva receta</Button><Button icon="plus" onClick={() => add('note')}>Nueva consulta</Button></div></div>
    <div className="record-list">
      {entries.map((entry) => {
        const patient = getPatient(data.patients, entry.item.patientId)
        return <article className={`record-card ${entry.type === 'prescription' ? 'prescription-card' : ''}`} key={`${entry.type}-${entry.id}`}>
          <div className="record-date"><strong>{dateLabel(entry.date, { day: '2-digit' })}</strong><span>{dateLabel(entry.date, { month: 'short' })}</span></div>
          <div className="record-rail"><i /></div>
          <div className="record-content">
            <div className="record-title"><div className="person-cell"><Avatar name={patient?.name ?? 'P'} species={patient?.species} small /><div><strong>{patient?.name ?? 'Paciente'}{entry.type === 'prescription' ? ' · Receta' : ''}</strong><span>{patient?.species} · {clientName(data.clients, patient?.clientId ?? '')}</span></div></div><span className="record-vet">{entry.type === 'prescription' ? `Aprobó ${entry.item.vet}` : entry.item.vet}</span></div>
            {entry.type === 'prescription'
              ? <><div className="record-detail"><span className="record-reason">{entry.item.medication}</span><span className="diagnosis-tag">{entry.item.route} · {entry.item.frequency} · {entry.item.duration}</span></div><p><strong>{entry.item.dosage}</strong>{entry.item.instructions ? ` · ${entry.item.instructions}` : ''}</p></>
              : <><div className="record-detail"><span className="record-reason">{entry.item.reason}</span>{entry.item.diagnosis && <span className="diagnosis-tag">{entry.item.diagnosis}</span>}</div><p>{entry.item.note || 'Sin notas adicionales.'}</p>{entry.item.weight > 0 && <div className="record-meta"><span>Peso registrado: <strong>{entry.item.weight} {patient?.unit ?? 'kg'}</strong></span></div>}</>}
          </div>
        </article>
      })}
      {entries.length === 0 && <EmptyState title="No hay consultas ni recetas" text="Las notas clínicas y recetas aparecerán aquí en orden cronológico." />}
    </div>
  </section>
}

function Vaccines({ data, searchMatches, add }: { data: VetAIData; searchMatches: (text: string) => boolean; add: (kind: string) => void }) {
  const today = todayCR()
  const list = data.vaccines.filter((vaccine) => searchMatches(`${vaccine.name} ${getPatientName(data.patients, vaccine.patientId)} ${vaccine.lot}`)).sort((a, b) => a.due.localeCompare(b.due))
  return <section className="panel table-panel"><div className="vaccine-summary"><div className="vaccine-summary-icon"><Icon name="syringe" /></div><div><strong>{data.vaccines.filter((vaccine) => vaccine.due < today).length} vencidas</strong><span>Requieren seguimiento prioritario</span></div><i /><div><strong>{data.vaccines.filter((vaccine) => vaccine.due >= today && vaccine.due <= dateOffset(30)).length} próximas</strong><span>En los próximos 30 días</span></div></div><Toolbar count={list.length} label="registros" add={() => add('vaccine')} button="Registrar vacuna" /><div className="table-scroll"><table><thead><tr><th>PRÓXIMO CONTROL</th><th>PACIENTE / GRUPO</th><th>VACUNA O CONTROL</th><th>APLICADA</th><th>LOTE</th><th>RESPONSABLE</th><th>ESTADO</th></tr></thead><tbody>{list.map((vaccine) => { const patient = getPatient(data.patients, vaccine.patientId); const overdue = vaccine.due < today; return <tr key={vaccine.id}><td><strong className={overdue ? 'overdue-text' : ''}>{dateLabel(vaccine.due, { day: 'numeric', month: 'short', year: 'numeric' })}</strong></td><td><div className="person-cell"><Avatar name={patient?.name ?? 'P'} species={patient?.species} small /><div><strong>{patient?.name ?? 'Paciente'}</strong><span>{patient?.species}{patient?.kind === 'group' ? ` · ${patient.groupSize} animales` : ''}</span></div></div></td><td>{vaccine.name}</td><td>{dateLabel(vaccine.date, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td className="muted-cell">{vaccine.lot || '—'}</td><td>{patient ? clientName(data.clients, patient.clientId) : '—'}</td><td><Status>{overdue ? 'Vencida' : vaccine.due <= dateOffset(30) ? 'Próxima' : 'Programada'}</Status></td></tr> })}</tbody></table>{list.length === 0 && <EmptyState title="No hay vacunas registradas" text="Registra aplicaciones y programas sus próximos refuerzos." />}</div></section>
}

function Inventory({ data, searchMatches, add, onImportProducts }: { data: VetAIData; searchMatches: (text: string) => boolean; add: (kind: string) => void; onImportProducts: (products: Omit<Product, 'id'>[]) => void }) {
  const [tab, setTab] = useState<'products' | 'movements'>('products')
  const [showImport, setShowImport] = useState(false)
  const products = data.products.filter((product) => searchMatches(`${product.name} ${product.category} ${product.sku} ${product.brand || ''} ${product.presentation || ''} ${product.species || ''} ${product.supplier || ''}`))
  const movements = data.movements.filter((movement) => searchMatches(`${data.products.find((product) => product.id === movement.productId)?.name ?? ''} ${movement.kind} ${movement.reason}`)).sort((a, b) => b.date.localeCompare(a.date))
  const low = products.filter((product) => product.stock <= product.minimum)
  return <section className="panel table-panel">
    <div className="inventory-cards"><div><span>Productos registrados</span><strong>{data.products.length}</strong><small>en {new Set(data.products.map((product) => product.category)).size} categorías</small></div><div className="inventory-warning"><span>Stock bajo</span><strong>{low.length}</strong><small>Revisar niveles mínimos</small></div><div><span>Valor de inventario</span><strong>{currency(data.products.reduce((total, product) => total + product.stock * product.price, 0))}</strong><small>según precio de venta</small></div></div>
    <div className="subtabs"><button className={tab === 'products' ? 'subtab-active' : ''} onClick={() => setTab('products')}>Productos <span>{data.products.length}</span></button><button className={tab === 'movements' ? 'subtab-active' : ''} onClick={() => setTab('movements')}>Movimientos <span>{data.movements.length}</span></button></div>
    {tab === 'products' ? <><div className="table-toolbar"><div className="table-count">{products.length} productos</div><div className="toolbar-actions"><Button variant="outline" icon="download" onClick={() => setShowImport(true)}>Importar CSV / Excel</Button><Button variant="outline" icon="plus" onClick={() => add('stock')}>Ajustar existencias</Button><Button icon="plus" onClick={() => add('product')}>Agregar producto</Button></div></div>
      <div className="table-scroll"><table><thead><tr><th>PRODUCTO</th><th>CATEGORÍA</th><th>LOTE / CÓDIGO</th><th>EXISTENCIAS</th><th>PRECIO BASE</th><th>VENCIMIENTO</th></tr></thead><tbody>{products.map((product) => { const isLow = product.stock <= product.minimum; return <tr key={product.id}><td><div className="product-name"><span className={`product-icon ${product.category === 'Vacunas' ? 'product-vaccine' : product.category === 'Medicamentos' ? 'product-med' : ''}`}><Icon name={product.category === 'Vacunas' ? 'syringe' : 'box'} size={16} /></span><div><strong>{product.name}</strong><span>{product.sku}</span></div></div></td><td><span className="species-pill">{product.category}</span></td><td className="muted-cell">{product.cabysCode || 'CAByS pendiente'}</td><td><div className="stock-level"><strong className={isLow ? 'overdue-text' : ''}>{product.stock}</strong><span> / mín. {product.minimum}</span>{isLow && <i />}</div></td><td>{currency(product.price)}<small className="invoice-product">IVA {product.ivaRate ?? 0}%</small></td><td>{product.expires ? dateLabel(product.expires, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</td></tr> })}</tbody></table>{products.length === 0 && <EmptyState title="No hay productos" text="Agrega medicamentos, vacunas o insumos al inventario." />}</div></> : <div className="table-scroll"><table><thead><tr><th>FECHA</th><th>PRODUCTO</th><th>MOVIMIENTO</th><th>CANTIDAD</th><th>MOTIVO / REFERENCIA</th></tr></thead><tbody>{movements.map((movement) => <tr key={movement.id}><td>{dateLabel(movement.date, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>{data.products.find((product) => product.id === movement.productId)?.name ?? 'Producto eliminado'}</td><td><Status>{movement.kind}</Status></td><td><strong>{movement.kind === 'Salida' ? '−' : '+'}{movement.quantity}</strong></td><td>{movement.reason || '—'}</td></tr>)}</tbody></table>{movements.length === 0 && <EmptyState title="Sin movimientos todavía" text="Las ventas y ajustes de existencias quedarán registrados aquí." />}</div>}
    {showImport && <ProductImport products={data.products} onClose={() => setShowImport(false)} onImport={onImportProducts} />}
  </section>
}

function Billing({ data, searchMatches, add, paid, toggleService }: { data: VetAIData; searchMatches: (text: string) => boolean; add: (kind: string) => void; paid: (id: string) => void; toggleService: (id: string) => void }) {
  const [tab, setTab] = useState<'invoices' | 'services'>('invoices')
  const invoices = data.invoices.filter((invoice) => searchMatches(`${invoice.number} ${invoice.description} ${clientName(data.clients, invoice.clientId)} ${getPatientName(data.patients, invoice.patientId)}`)).sort((a, b) => b.date.localeCompare(a.date))
  const outstanding = data.invoices.filter((invoice) => invoice.status === 'Pendiente').reduce((sum, invoice) => sum + invoice.amount, 0)
  const paidThisMonth = data.invoices.filter((invoice) => invoice.date.slice(0, 7) === todayCR().slice(0, 7) && invoice.status === 'Pagada').reduce((sum, invoice) => sum + invoice.amount, 0)
  return <section className="panel table-panel">
    <div className="billing-cards"><div><span>Ingresos cobrados este mes</span><strong>{currency(paidThisMonth)}</strong><small>Según pagos registrados</small></div><div><span>Saldo pendiente</span><strong>{currency(outstanding)}</strong><small>{data.invoices.filter((invoice) => invoice.status === 'Pendiente').length} cuentas por cobrar</small></div><div><span>Servicios activos</span><strong>{data.services.filter((service) => service.active).length}</strong><small>{data.invoices.length} facturas internas registradas</small></div></div>
    <div className="billing-note"><Icon name="alert" size={16} /><span>Las facturas guardadas son borradores internos; todavía no se firman ni se envían a Hacienda. No las entregues como comprobantes fiscales.</span></div>
    <div className="subtabs"><button className={tab === 'invoices' ? 'subtab-active' : ''} onClick={() => setTab('invoices')}>Facturas internas <span>{data.invoices.length}</span></button><button className={tab === 'services' ? 'subtab-active' : ''} onClick={() => setTab('services')}>Servicios y precios <span>{data.services.length}</span></button></div>
    {tab === 'invoices' ? <>
      <Toolbar count={invoices.length} label="facturas" add={() => add('invoice')} button="Nueva factura" />
      <div className="table-scroll"><table><thead><tr><th>NÚMERO</th><th>FECHA</th><th>CLIENTE</th><th>PACIENTE</th><th>DETALLE</th><th>SUBTOTAL</th><th>IVA</th><th>TOTAL</th><th>PAGO</th><th>FISCAL</th><th></th></tr></thead><tbody>{invoices.map((invoice) => { const product = data.products.find((item) => item.id === invoice.productId); const lineSummary = invoice.lines?.map((line) => `${line.quantity} × ${line.description}`).join(', '); return <tr key={invoice.id}><td><strong className="invoice-number">{invoice.number}</strong></td><td>{dateLabel(invoice.date, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>{clientName(data.clients, invoice.clientId)}</td><td>{getPatientName(data.patients, invoice.patientId)}</td><td>{lineSummary || invoice.description}{product ? <small className="invoice-product">{invoice.quantity ?? 1} × {product.name}</small> : null}{invoice.professionalFeeTotal ? <small className="invoice-product">Honorarios incluidos: {currency(invoice.professionalFeeTotal)}</small> : null}</td><td>{invoice.subtotal !== undefined ? currencyExact(invoice.subtotal) : '—'}</td><td>{invoice.taxTotal !== undefined ? currencyExact(invoice.taxTotal) : '—'}</td><td><strong>{currencyExact(invoice.amount)}</strong></td><td><Status>{invoice.status}</Status></td><td><span className="internal-draft-status">Borrador</span></td><td>{invoice.status === 'Pendiente' ? <button className="small-action" onClick={() => paid(invoice.id)}>Registrar pago</button> : <button className="row-more" aria-label={`Imprimir ${invoice.number}`} onClick={() => window.print()}><Icon name="print" /></button>}</td></tr> })}</tbody></table>{invoices.length === 0 && <EmptyState title="No hay facturas internas" text="Agrega servicios o productos del catálogo para crear la primera." />}</div>
    </> : <>
      <div className="table-toolbar"><div className="table-count">{data.services.length} servicios · IVA y honorario configurables</div><div className="toolbar-actions"><Button icon="plus" onClick={() => add('service')}>Agregar servicio</Button></div></div>
      <div className="table-scroll"><table><thead><tr><th>SERVICIO</th><th>CATEGORÍA</th><th>PRECIO ANTES DE IVA</th><th>IVA CONFIGURADO</th><th>HONORARIO INCLUIDO</th><th>CAByS</th><th>ESTADO</th><th></th></tr></thead><tbody>{data.services.map((service) => <tr key={service.id}><td><strong>{service.name}</strong>{service.description && <small className="invoice-product">{service.description}</small>}</td><td>{service.category || '—'}</td><td>{currency(service.price)}</td><td>{service.ivaRate}%</td><td>{currency(service.professionalFee)}</td><td>{service.cabysCode || 'Pendiente'}</td><td><Status>{service.active ? 'Activo' : 'Inactivo'}</Status></td><td><button className="small-action" onClick={() => toggleService(service.id)}>{service.active ? 'Desactivar' : 'Activar'}</button></td></tr>)}</tbody></table>{data.services.length === 0 && <EmptyState title="Catálogo vacío" text="Agrega servicios con su precio, IVA, honorario incluido y CAByS." />}</div>
      <p className="billing-catalog-footnote">Los precios e impuestos son configurables por clínica. Confirma la tarifa tributaria y el código CAByS aplicable antes de usar los datos para una emisión fiscal.</p>
    </>}
  </section>
}

function Reports({ data }: { data: VetAIData }) {
  const services: Record<string, number> = {}
  data.appointments.forEach((appointment) => { services[appointment.service] = (services[appointment.service] ?? 0) + 1 })
  const topServices = Object.entries(services).sort((a, b) => b[1] - a[1]).slice(0, 5)
  const species: Record<string, number> = {}
  data.patients.forEach((patient) => { species[patient.species] = (species[patient.species] ?? 0) + (patient.kind === 'group' ? patient.groupSize : 1) })
  const max = Math.max(1, ...Object.values(species))
  const total = data.invoices.filter((invoice) => invoice.status === 'Pagada').reduce((sum, invoice) => sum + invoice.amount, 0)
  return <div className="reports-grid"><section className="panel report-panel"><div className="panel-heading"><div><span className="eyebrow">PACIENTES</span><h2>Distribución por especie</h2></div></div><div className="species-chart">{Object.entries(species).sort((a, b) => b[1] - a[1]).map(([name, count]) => <div className="species-bar-row" key={name}><span>{speciesEmoji[name]} {name}</span><div className="bar-track"><i style={{ width: `${Math.max(4, count / max * 100)}%` }} /></div><strong>{count}</strong></div>)}</div></section><section className="panel report-panel"><div className="panel-heading"><div><span className="eyebrow">ACTIVIDAD</span><h2>Servicios más agendados</h2></div></div><div className="service-list">{topServices.map(([name, count], index) => <div className="service-row" key={name}><span className="service-rank">0{index + 1}</span><span>{name}</span><strong>{count}</strong></div>)}{topServices.length === 0 && <EmptyState title="Sin actividad todavía" text="Las citas aparecerán en este resumen." />}</div></section><section className="panel report-highlight"><span className="eyebrow">COBROS REGISTRADOS</span><strong>{currency(total)}</strong><span>Pagos ingresados desde el inicio del demo.</span><div className="highlight-paw">🐾</div></section></div>
}

function AssistantDemo({ data }: { data: VetAIData }) {
  const [reportText, setReportText] = useState('')
  const [summary, setSummary] = useState('')
  const [cashClose, setCashClose] = useState('')
  const today = todayCR()
  const closeCash = () => {
    const todays = data.invoices.filter((invoice) => invoice.date === today)
    const paid = todays.filter((invoice) => invoice.status === 'Pagada')
    const pending = todays.filter((invoice) => invoice.status === 'Pendiente')
    setCashClose(`Cierre de prueba · ${dateLabel(today, { day: 'numeric', month: 'long', year: 'numeric' })}. ${paid.length} cuentas pagadas por ${currency(paid.reduce((total, invoice) => total + invoice.amount, 0))}; ${pending.length} pendientes por ${currency(pending.reduce((total, invoice) => total + invoice.amount, 0))}. Este cálculo usa cuentas marcadas como pagadas, no una conciliación de caja real.`)
  }
  const fillSample = () => {
    setReportText('Hoy atendimos siete pacientes de distintas especies. Nala recibió control anual y vacuna antirrábica. Milo regresará para seguimiento dermatológico. El lote de terneras tiene un refuerzo pendiente y hay que reponer triple felina. Se registraron consultas y cobros del día.')
    setSummary('')
  }
  const summarize = () => {
    const cleaned = reportText.trim().replace(/\s+/g, ' ')
    if (!cleaned) {
      setSummary('Pega una nota o carga el ejemplo para crear un resumen de prueba.')
      return
    }
    const sentences = cleaned.match(/[^.!?]+[.!?]?/g) ?? [cleaned]
    const relevant = sentences.slice(0, 3).join(' ').trim()
    setSummary(`Resumen de prueba: ${relevant}${sentences.length > 3 ? ' …' : ''}`)
  }
  return <section className="panel assistant-panel">
    <div className="assistant-heading"><div><span className="eyebrow">ASISTENTE OPEN VET · PRUEBA</span><h2>Comandos y reportes</h2><p>Simulaciones locales. No se llama a OpenAI y no se necesita API key.</p></div><span className="demo-ai-chip">MODO DEMO</span></div>
    <div className="assistant-grid">
      <div className="assistant-block"><div className="assistant-block-title"><span className="assistant-icon">₡</span><div><strong>Cierre de caja</strong><small>Calculado desde cobros del día</small></div></div><Button icon="chart" onClick={closeCash}>Generar cierre de prueba</Button>{cashClose && <div className="assistant-output">{cashClose}</div>}</div>
      <div className="assistant-block"><div className="assistant-block-title"><span className="assistant-icon assistant-icon-purple">✎</span><div><strong>Resumen de reporte</strong><small>Pega texto o prueba el flujo de transcripción</small></div></div><textarea className="assistant-textarea" value={reportText} onChange={(event) => setReportText(event.target.value)} placeholder="Escribe o pega aquí el reporte de voz transcrito…" /><div className="assistant-actions"><Button variant="outline" onClick={fillSample}>Simular transcripción</Button><Button onClick={summarize}>Resumir prueba</Button></div>{summary && <div className="assistant-output">{summary}</div>}</div>
    </div>
  </section>
}

function Settings({ clinicId, role, clinicName, organizationType, isDemo, initialInviteCode, exportBackup, resetDemo }: { clinicId: string; role: 'owner' | 'member'; clinicName: string; organizationType: OrganizationType; isDemo: boolean; initialInviteCode: string; exportBackup: () => void; resetDemo: () => void }) {
  const [haciendaStatus, setHaciendaStatus] = useState<{ configured: boolean; environment?: 'sandbox' | 'production'; taxpayerId?: string; username?: string; updatedAt?: string } | null>(null)
  const [haciendaLoading, setHaciendaLoading] = useState(false)
  const [haciendaSaving, setHaciendaSaving] = useState(false)
  const [haciendaMessage, setHaciendaMessage] = useState('')
  const [haciendaError, setHaciendaError] = useState('')

  const loadHaciendaStatus = async () => {
    if (isDemo || role !== 'owner') return
    const user = firebaseAuth?.currentUser
    if (!user) return
    setHaciendaLoading(true)
    setHaciendaError('')
    try {
      const token = await user.getIdToken()
      const response = await fetch(`/api/hacienda/credentials?clinicId=${encodeURIComponent(clinicId)}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      const payload = await readApiJson<NonNullable<typeof haciendaStatus>>(response)
      setHaciendaStatus(payload)
    } catch (error) {
      setHaciendaError(error instanceof Error ? error.message : 'No se pudo consultar la configuración de TRIBU.')
    } finally {
      setHaciendaLoading(false)
    }
  }

  useEffect(() => {
    if (!isDemo) void loadHaciendaStatus()
  }, [isDemo, role, clinicId])

  const saveHaciendaCredentials = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const fileInput = form.elements.namedItem('p12File') as HTMLInputElement | null
    const file = fileInput?.files?.[0]
    if (!file) {
      setHaciendaError('Selecciona el archivo de certificado .p12.')
      return
    }
    if (!file.name.toLowerCase().endsWith('.p12') || file.size > 512_000) {
      setHaciendaError('El certificado debe ser un archivo .p12 de hasta 512 KB.')
      return
    }

    setHaciendaSaving(true)
    setHaciendaMessage('')
    setHaciendaError('')
    try {
      const user = firebaseAuth?.currentUser
      if (!user) throw new Error('Vuelve a iniciar sesión para guardar las credenciales.')
      const token = await user.getIdToken()
      const bytes = new Uint8Array(await file.arrayBuffer())
      let binary = ''
      for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000))
      }
      const formData = new FormData(form)
      const response = await fetch('/api/hacienda/credentials', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clinicId,
          environment: formData.get('environment'),
          taxpayerIdType: formData.get('taxpayerIdType'),
          taxpayerId: formData.get('taxpayerId'),
          username: formData.get('username'),
          password: formData.get('password'),
          p12Base64: btoa(binary),
          p12Pin: formData.get('p12Pin'),
        }),
      })
      const payload = await readApiJson<{ configured?: boolean; environment?: 'sandbox' | 'production'; taxpayerId?: string; username?: string; updatedAt?: string }>(response)
      if (!payload.configured) throw new Error('El servidor no confirmó las credenciales.')
      setHaciendaStatus(payload as NonNullable<typeof haciendaStatus>)
      setHaciendaMessage('Acceso de Hacienda y certificado validados; las credenciales se guardaron cifradas en el servidor.')
      form.reset()
    } catch (error) {
      setHaciendaError(error instanceof Error ? error.message : 'No se pudieron guardar las credenciales.')
    } finally {
      setHaciendaSaving(false)
    }
  }

  const removeHaciendaCredentials = async () => {
    try {
      const user = firebaseAuth?.currentUser
      if (!user) throw new Error('Vuelve a iniciar sesión para quitar las credenciales.')
      const token = await user.getIdToken()
      const response = await fetch(`/api/hacienda/credentials?clinicId=${encodeURIComponent(clinicId)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } })
      await readApiJson<{ configured: false }>(response)
      setHaciendaStatus({ configured: false })
      setHaciendaMessage('Se eliminaron las credenciales guardadas en el servidor.')
      setHaciendaError('')
    } catch (error) {
      setHaciendaError(error instanceof Error ? error.message : 'No se pudieron eliminar las credenciales.')
    }
  }

  return <div className="settings-grid">
    <section className="panel settings-panel">
      <div className="panel-heading"><div><span className="eyebrow">{organizationType === 'store' ? 'PERFIL DE TIENDA' : 'PERFIL DE CLÍNICA'}</span><h2>Datos generales</h2></div><Button variant="secondary" onClick={() => window.print()}>Imprimir resumen</Button></div>
      <div className="clinic-profile"><div className="clinic-logo">{clinicName.split(/\s+/).map((word) => word[0]).slice(0, 2).join('').toUpperCase()}</div><div><strong>{clinicName}</strong><span>{organizationType === 'store' ? 'Catálogo veterinario comercial' : 'Servicios veterinarios multi-especie'}</span></div></div>
      <div className="settings-fields"><div><span>País</span><strong>Costa Rica</strong></div><div><span>Moneda</span><strong>Colón costarricense · CRC (₡)</strong></div><div><span>Zona horaria</span><strong>America/Costa_Rica (UTC−06:00)</strong></div><div><span>Idioma</span><strong>Español</strong></div><div><span>Identificación tributaria</span><strong className="pending-value">Pendiente de configurar</strong></div></div>
    </section>
    <section className="panel settings-panel">
      <div className="panel-heading"><div><span className="eyebrow">DATOS</span><h2>{isDemo ? 'Almacenamiento local' : 'Base de datos Firestore'}</h2></div><span className="local-chip"><i /> {isDemo ? 'Solo este navegador' : 'Espacio privado'}</span></div>
      <p className="settings-copy">{isDemo ? 'El modo demo guarda ejemplos en este navegador. Los datos de demostración se pueden restaurar desde aquí.' : 'Los registros de esta clínica se sincronizan en Firestore y los comparten las cuentas con membresía activa. La persona propietaria administra invitaciones y accesos.'}</p>
      <div className="settings-action"><div><strong>Descargar respaldo</strong><span>Guarda una copia JSON de los registros actuales.</span></div><Button variant="outline" icon="download" onClick={exportBackup}>Descargar</Button></div>
      {isDemo && <div className="settings-action"><div><strong>Restaurar datos de demostración</strong><span>Vuelve a cargar los ejemplos iniciales.</span></div><Button variant="ghost" onClick={resetDemo}>Restaurar</Button></div>}
    </section>
    {!isDemo && <ClinicTeam key={clinicId} clinicId={clinicId} role={role} initialInviteCode={initialInviteCode} />}
    {organizationType === 'clinic' && <section className="panel settings-panel full-span">
      <div className="panel-heading"><div><span className="eyebrow">FACTURACIÓN ELECTRÓNICA</span><h2>Hacienda / TRIBU-CR</h2></div><span className={haciendaStatus?.configured ? 'local-chip' : 'pending-chip'}>{haciendaStatus?.configured ? 'Acceso validado' : 'Emisión fiscal pendiente'}</span></div>
      <p className="settings-copy">Los comprobantes actuales siguen siendo borradores internos. Puedes preparar aquí la conexión segura: el servidor valida tu usuario/contraseña y el certificado .p12; el SDK obtiene el token temporal de Hacienda. Esto aún no envía facturas.</p>
      {isDemo ? <div className="hacienda-message">La conexión tributaria solo está disponible en una cuenta autenticada, nunca en el modo demo.</div> : role !== 'owner' ? <div className="hacienda-message">Solo la persona propietaria de la clínica puede administrar las credenciales de Hacienda.</div> : <>
        {haciendaStatus?.configured && <div className="hacienda-credential-status"><strong>Credenciales guardadas y cifradas</strong><span>{haciendaStatus.environment === 'sandbox' ? 'Pruebas (sandbox)' : 'Producción'} · Identificación {haciendaStatus.taxpayerId} · Usuario {haciendaStatus.username}</span><Button variant="ghost" onClick={() => { void removeHaciendaCredentials() }}>Eliminar conexión</Button></div>}
        {haciendaError && <div className="hacienda-message hacienda-error" role="alert">{haciendaError}</div>}
        {haciendaMessage && <div className="hacienda-message hacienda-success" role="status">{haciendaMessage}</div>}
        {haciendaLoading && <p className="settings-copy">Consultando conexión segura…</p>}
        <form className="hacienda-form" onSubmit={(event) => { void saveHaciendaCredentials(event) }}>
          <div className="form-grid">
            <label className="form-field"><span>Ambiente de Hacienda</span><select name="environment" defaultValue="sandbox"><option value="sandbox">Pruebas (sandbox)</option><option value="production">Producción</option></select></label>
            <label className="form-field"><span>Tipo de identificación tributaria</span><select name="taxpayerIdType" defaultValue="02"><option value="01">Persona física</option><option value="02">Persona jurídica</option><option value="03">DIMEX</option><option value="04">NITE</option></select></label>
            <label className="form-field"><span>Número de identificación</span><input name="taxpayerId" inputMode="numeric" pattern="[0-9]{9,12}" minLength={9} maxLength={12} required placeholder="Solo números" /></label>
            <label className="form-field"><span>Usuario de acceso a Hacienda / IDP</span><input name="username" autoComplete="username" required minLength={3} maxLength={200} /></label>
            <label className="form-field"><span>Contraseña de Hacienda</span><input name="password" type="password" autoComplete="new-password" required maxLength={500} /></label>
            <label className="form-field"><span>PIN del certificado .p12</span><input name="p12Pin" type="password" autoComplete="new-password" required maxLength={200} /></label>
            <label className="form-field field-wide"><span>Certificado criptográfico (.p12, máximo 512 KB)</span><input name="p12File" type="file" accept=".p12,application/x-pkcs12" required /></label>
          </div>
          <p className="hacienda-form-note">Envío cifrado por HTTPS a Open Vet. El certificado y las claves solo viven en memoria durante el envío y se guardan cifrados en Firestore del servidor; nunca se guardan en este navegador. Elige sandbox para validar antes de producción.</p>
          <div className="hacienda-form-actions"><Button type="submit" icon="check" disabled={haciendaSaving}>{haciendaSaving ? 'Validando y guardando…' : 'Validar y guardar conexión'}</Button><Button type="button" variant="ghost" onClick={() => { void loadHaciendaStatus() }}>Actualizar estado</Button></div>
        </form>
      </>}
      <div className="compliance-reference"><span>Referencias de integración:</span><a href="https://github.com/DojoCodingLabs/hacienda-cr" target="_blank" rel="noreferrer">SDK TypeScript para Hacienda v4.4 <Icon name="chevron" size={13} /></a><a href="https://www.hacienda.go.cr/docs/ANEXOS_Y_ESTRUCTURAS_V4.4.pdf" target="_blank" rel="noreferrer">Anexos y estructuras oficiales v4.4 <Icon name="chevron" size={13} /></a><a href="https://www.hacienda.go.cr/docs/REGLAMENTO_DE_COMPROBANTES_ELECTRONICOS.pdf" target="_blank" rel="noreferrer">Reglamento de comprobantes electrónicos <Icon name="chevron" size={13} /></a></div>
    </section>}
    <section className="settings-footnote"><Icon name="alert" size={16} /><span>La licencia del repositorio es GPL-3.0. La estrategia de distribución debe revisarse antes de comercializar el servicio.</span></section>
  </div>
}
