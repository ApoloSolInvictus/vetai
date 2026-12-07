import { useMemo, useState } from 'react'
import type { Product } from './types'

type ImportRow = { row: number; product?: Omit<Product, 'id'>; status: string }
type Props = { products: Product[]; onClose: () => void; onImport: (products: Omit<Product, 'id'>[]) => void }

const aliases: Record<string, string[]> = {
  name: ['nombre', 'producto', 'descripcion', 'descripción', 'articulo', 'artículo'],
  sku: ['sku', 'codigo', 'código', 'codigo de barras', 'código de barras', 'barcode', 'plu'],
  category: ['categoria', 'categoría', 'rubro', 'familia', 'tipo'],
  brand: ['marca', 'laboratorio', 'fabricante'],
  presentation: ['presentacion', 'presentación', 'formato', 'tamano', 'tamaño', 'empaque'],
  species: ['especie', 'animal', 'especies'],
  unit: ['unidad', 'unidad de venta', 'unidad venta'],
  cost: ['costo', 'costo unitario', 'precio costo', 'precio de costo'],
  price: ['precio', 'precio de venta', 'precio venta', 'pvp'],
  stock: ['stock', 'existencias', 'inventario', 'cantidad', 'existencia'],
  minimum: ['minimo', 'mínimo', 'stock minimo', 'stock mínimo', 'minimo stock'],
  ivaRate: ['iva', 'iva %', 'impuesto', 'tarifa iva'],
  cabysCode: ['cabys', 'codigo cabys', 'código cabys'],
  supplier: ['proveedor', 'distribuidor'],
  lot: ['lote', 'numero de lote', 'número de lote'],
  expires: ['vencimiento', 'vence', 'fecha de vencimiento', 'caducidad'],
  requiresPrescription: ['requiere receta', 'receta', 'requiere prescripcion', 'requiere prescripción'],
  refrigerated: ['refrigerado', 'refrigeracion', 'refrigeración', 'cadena de frio', 'cadena de frío'],
  published: ['publicar en tienda', 'publicado', 'tienda online', 'visible en tienda', 'publicar'],
}

const normalizeHeader = (value: unknown) => String(value ?? '').trim().toLocaleLowerCase('es-CR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ')

const parseCsv = (text: string): unknown[][] => {
  const source = text.replace(/^\uFEFF/, '')
  const firstLine = source.split(/\r?\n/, 1)[0] ?? ''
  const delimiters = [',', ';', '\t']
  let delimiter = ','
  let bestCount = -1
  for (const candidate of delimiters) {
    let count = 0
    let quoted = false
    for (let index = 0; index < firstLine.length; index += 1) {
      if (firstLine[index] === '"') {
        if (quoted && firstLine[index + 1] === '"') index += 1
        else quoted = !quoted
      } else if (!quoted && firstLine[index] === candidate) count += 1
    }
    if (count > bestCount) { bestCount = count; delimiter = candidate }
  }

  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    if (char === '"') {
      if (quoted && source[index + 1] === '"') { field += '"'; index += 1 }
      else quoted = !quoted
    } else if (!quoted && char === delimiter) {
      row.push(field); field = ''
    } else if (!quoted && (char === '\n' || char === '\r')) {
      if (char === '\r' && source[index + 1] === '\n') index += 1
      row.push(field); field = ''
      if (row.some((value) => value.trim())) rows.push(row)
      row = []
    } else field += char
  }
  row.push(field)
  if (row.some((value) => value.trim())) rows.push(row)
  return rows
}

const parseNumber = (value: unknown, field: string): number => {
  if (value === '' || value === null || value === undefined) return 0
  if (typeof value === 'number' && Number.isFinite(value)) return value
  let source = String(value).trim().replace(/[₡$\s]/g, '')
  if (source.includes(',') && source.includes('.')) {
    source = source.lastIndexOf(',') > source.lastIndexOf('.')
      ? source.replace(/\./g, '').replace(',', '.')
      : source.replace(/,/g, '')
  } else if (source.includes(',')) {
    source = /,\d{1,2}$/.test(source) ? source.replace(',', '.') : source.replace(/,/g, '')
  } else if (/\.\d{3}$/.test(source)) source = source.replace('.', '')
  const number = Number(source)
  if (!Number.isFinite(number) || number < 0) throw new Error(`${field}: usa un número igual o mayor que cero.`)
  return number
}

const parseDate = (value: unknown): string => {
  if (value === '' || value === null || value === undefined) return ''
  if (value instanceof Date && !Number.isNaN(value.valueOf())) return value.toISOString().slice(0, 10)
  const text = String(value).trim()
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  const local = text.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/)
  const parts = iso ? [Number(iso[1]), Number(iso[2]), Number(iso[3])] : local ? [Number(local[3]), Number(local[2]), Number(local[1])] : null
  if (!parts) throw new Error('vencimiento: usa AAAA-MM-DD o DD/MM/AAAA.')
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
  if (date.getUTCFullYear() !== parts[0] || date.getUTCMonth() !== parts[1] - 1 || date.getUTCDate() !== parts[2]) throw new Error('vencimiento: la fecha no existe.')
  return date.toISOString().slice(0, 10)
}

const parseBoolean = (value: unknown): boolean => ['si', 'sí', 'true', '1', 'yes', 'x'].includes(normalizeHeader(value))
const csvCell = (value: string) => `"${value.replace(/"/g, '""')}"`

export default function ProductImport({ products, onClose, onImport }: Props) {
  const [rows, setRows] = useState<ImportRow[]>([])
  const [fileName, setFileName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const existingSkus = useMemo(() => new Set(products.map((product) => product.sku.trim().toLocaleLowerCase()).filter(Boolean)), [products])
  const readyRows = rows.filter((row) => row.product && row.status === 'Listo')
  const skippedRows = rows.length - readyRows.length

  const downloadTemplate = () => {
    const headers = ['SKU', 'Nombre', 'Categoría', 'Marca', 'Presentación', 'Especie', 'Unidad', 'Costo', 'Precio', 'Stock', 'Stock mínimo', 'IVA %', 'Código CAByS', 'Proveedor', 'Lote', 'Vencimiento', 'Requiere receta', 'Refrigerado', 'Publicar en tienda']
    const contents = `\uFEFF${headers.map(csvCell).join(';')}\r\n`
    const url = URL.createObjectURL(new Blob([contents], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'plantilla-inventario-open-vet.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  const loadFile = async (file?: File) => {
    setError('')
    setRows([])
    if (!file) return
    setFileName(file.name)
    if (file.size > 10 * 1024 * 1024) { setError('El archivo supera el máximo de 10 MB.'); return }
    const extension = file.name.toLocaleLowerCase().split('.').pop()
    if (!['csv', 'xlsx', 'xls'].includes(extension || '')) { setError('Selecciona un archivo .csv, .xlsx o .xls.'); return }
    setBusy(true)
    try {
      let table: unknown[][]
      if (extension === 'csv') {
        table = parseCsv(await file.text())
      } else {
        const XLSX = await import('xlsx')
        const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true })
        const sheetName = workbook.SheetNames[0]
        const sheet = sheetName ? workbook.Sheets[sheetName] : undefined
        if (!sheet) throw new Error('El archivo no contiene una hoja con productos.')
        table = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: false, blankrows: false })
      }
      if (table.length < 2) throw new Error('El archivo necesita encabezados y al menos una fila de producto.')
      if (table.length > 5001) throw new Error('El archivo supera el máximo de 5,000 productos por carga.')
      const headers = table[0].map(normalizeHeader)
      const columnIndex = (field: string) => {
        const accepted = aliases[field].map(normalizeHeader)
        return headers.findIndex((header) => accepted.includes(header))
      }
      if (columnIndex('name') < 0 || columnIndex('sku') < 0 || columnIndex('price') < 0) throw new Error('Incluye las columnas Nombre, SKU y Precio. Puedes descargar la plantilla para ver todos los campos.')

      const seen = new Set<string>()
      const parsed = table.slice(1).map((cells, index): ImportRow => {
        const value = (field: string) => {
          const column = columnIndex(field)
          return column < 0 ? '' : cells[column] ?? ''
        }
        try {
          const name = String(value('name')).trim()
          const sku = String(value('sku')).trim()
          if (!name) throw new Error('falta el nombre del producto.')
          if (!sku) throw new Error('falta el SKU o código de barras.')
          if (String(value('price')).trim() === '') throw new Error('falta el precio de venta.')
          const key = sku.toLocaleLowerCase()
          if (existingSkus.has(key)) throw new Error('el SKU ya existe; se omite para no duplicar ni sobreescribir existencias.')
          if (seen.has(key)) throw new Error('el SKU aparece más de una vez en el archivo.')
          const ivaRate = parseNumber(value('ivaRate'), 'IVA')
          if (ivaRate > 100) throw new Error('IVA: usa un porcentaje entre 0 y 100.')
          const product: Omit<Product, 'id'> = {
            name, sku, category: String(value('category') || 'General').trim() || 'General',
            brand: String(value('brand')).trim() || undefined,
            presentation: String(value('presentation')).trim() || undefined,
            species: String(value('species')).trim() || undefined,
            unit: String(value('unit')).trim() || undefined,
            cost: parseNumber(value('cost'), 'Costo'),
            price: parseNumber(value('price'), 'Precio'),
            stock: parseNumber(value('stock'), 'Stock'),
            minimum: parseNumber(value('minimum'), 'Stock mínimo'),
            ivaRate,
            cabysCode: String(value('cabysCode')).trim(),
            supplier: String(value('supplier')).trim() || undefined,
            lot: String(value('lot')).trim() || undefined,
            expires: parseDate(value('expires')),
            requiresPrescription: parseBoolean(value('requiresPrescription')),
            refrigerated: parseBoolean(value('refrigerated')),
            published: columnIndex('published') < 0 || !String(value('published')).trim() ? undefined : parseBoolean(value('published')),
          }
          seen.add(key)
          return { row: index + 2, product, status: 'Listo' }
        } catch (rowError) {
          return { row: index + 2, status: rowError instanceof Error ? rowError.message : 'fila inválida.' }
        }
      })
      setRows(parsed)
      if (!parsed.some((row) => row.product)) setError('No hay productos listos para importar. Revisa las filas marcadas.')
    } catch (readError) {
      setError(readError instanceof Error ? readError.message : 'No se pudo leer el archivo.')
    } finally {
      setBusy(false)
    }
  }

  const confirmImport = () => {
    if (!readyRows.length) return
    onImport(readyRows.map((row) => row.product!))
    onClose()
  }

  return <div className="product-import-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="product-import-modal" role="dialog" aria-modal="true" aria-labelledby="product-import-title">
      <div className="product-import-heading"><div><span className="eyebrow">INVENTARIO</span><h2 id="product-import-title">Importar productos</h2><p>Sube CSV o Excel. La vista previa detecta filas inválidas y SKU repetidos antes de guardar.</p></div><button type="button" className="row-more" onClick={onClose} aria-label="Cerrar">×</button></div>
      <div className="product-import-actions"><button type="button" className="button button-outline" onClick={downloadTemplate}>Descargar plantilla CSV</button><label className="button button-secondary product-import-file">Elegir CSV o Excel<input type="file" accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" onChange={(event) => { void loadFile(event.currentTarget.files?.[0]); event.currentTarget.value = '' }} /></label></div>
      <p className="product-import-help">Columnas requeridas: <strong>Nombre</strong>, <strong>SKU</strong> y <strong>Precio</strong>. Las demás son opcionales. Máximo 10 MB y 5,000 filas.</p>
      {fileName && <p className="product-import-filename">Archivo: {fileName}</p>}
      {busy && <p className="product-import-help">Leyendo el archivo…</p>}
      {error && <div className="login-message login-error" role="alert">{error}</div>}
      {rows.length > 0 && <>
        <div className="product-import-summary"><strong>{readyRows.length} listos para importar</strong><span>{skippedRows} omitidos o con errores</span></div>
        <div className="product-import-preview"><table><thead><tr><th>Fila</th><th>Producto</th><th>SKU</th><th>Stock</th><th>Precio</th><th>Resultado</th></tr></thead><tbody>{rows.slice(0, 100).map((row) => <tr key={row.row}><td>{row.row}</td><td>{row.product?.name || '—'}</td><td>{row.product?.sku || '—'}</td><td>{row.product?.stock ?? '—'}</td><td>{row.product?.price ?? '—'}</td><td className={row.product ? 'product-import-ready' : 'product-import-error'}>{row.product ? row.status : row.status}</td></tr>)}</tbody></table>{rows.length > 100 && <p className="product-import-help">Vista previa limitada a las primeras 100 filas.</p>}</div>
      </>}
      <div className="product-import-footer"><button type="button" className="button button-ghost" onClick={onClose}>Cancelar</button><button type="button" className="button button-primary" onClick={confirmImport} disabled={!readyRows.length || busy}>{readyRows.length ? `Importar ${readyRows.length} productos` : 'Importar productos'}</button></div>
    </section>
  </div>
}
