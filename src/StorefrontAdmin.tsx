import { useEffect, useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import type { ClinicRole, OrganizationType } from './ClinicAccess'
import { firebaseDb } from './firebase'
import { setStorefrontActive } from './storefrontData'
import type { Product } from './types'

export default function StorefrontAdmin({ storeId, storeName, organizationType, role, products, onToggleProduct }: {
  storeId: string
  storeName: string
  organizationType: OrganizationType
  role: ClinicRole
  products: Product[]
  onToggleProduct: (productId: string) => void
}) {
  const [active, setActive] = useState(false)
  const [known, setKnown] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const publishedCount = products.filter((product) => product.published).length

  useEffect(() => {
    let cancelled = false
    if (!firebaseDb) { setError('Firestore no está configurado.'); setLoading(false); return }
    getDoc(doc(firebaseDb, 'storefronts', storeId)).then((snapshot) => {
      if (cancelled) return
      setKnown(snapshot.exists())
      setActive(snapshot.exists() && snapshot.data().active === true)
    }).catch((loadError) => {
      if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'No se pudo cargar la tienda.')
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [storeId])

  const toggleStore = async () => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await setStorefrontActive(storeId, storeName, organizationType, !active)
      setActive(!active)
      setKnown(true)
      setNotice(!active ? 'La tienda ya puede aparecer en el portal de clientes.' : 'La tienda se ocultó del portal. Los pedidos existentes siguen guardados.')
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'No se pudo actualizar la tienda. Revisa las reglas de Firestore.')
    } finally { setBusy(false) }
  }

  return <div className="store-admin-grid">
    <section className="panel store-admin-panel">
      <div className="panel-heading"><div><span className="eyebrow">CATÁLOGO PARA CLIENTES</span><h2>{storeName}</h2></div><span className={active ? 'store-active-chip' : 'pending-chip'}>{loading ? 'Cargando…' : active ? 'Tienda visible' : 'Tienda oculta'}</span></div>
      <p className="settings-copy">{organizationType === 'store' ? 'Este espacio administra el catálogo independiente de la tienda.' : 'Cada clínica administra su propio catálogo. El cliente puede elegir esta clínica en su portal.'} Los precios se muestran como referencia y el inventario se confirma antes de preparar un pedido.</p>
      <div className="store-admin-stats"><div><span>Productos en inventario</span><strong>{products.length}</strong></div><div><span>Publicados en el portal</span><strong>{publishedCount}</strong></div><div><span>Datos privados</span><strong>No publicados</strong></div></div>
      {role === 'owner' && <button className="store-toggle-button" disabled={busy || loading} onClick={() => { void toggleStore() }}>{busy ? 'Guardando…' : active ? 'Ocultar tienda a clientes' : known ? 'Publicar tienda' : 'Crear y publicar tienda'}</button>}
      {error && <div className="marketplace-message marketplace-error" role="alert">{error}</div>}{notice && <div className="marketplace-message" role="status">{notice}</div>}
      <p className="store-admin-note">Solo el catálogo visible, el precio de venta y una señal de disponibilidad llegan al portal. Costos, SKU, lotes, vencimientos y cantidades exactas permanecen en el inventario privado.</p>
    </section>
    <section className="panel store-products-panel">
      <div className="panel-heading"><div><span className="eyebrow">PUBLICACIÓN POR PRODUCTO</span><h2>Productos visibles</h2></div></div>
      {products.length === 0 ? <div className="marketplace-empty-inline">Carga un CSV o Excel desde Inventario. En la plantilla puedes definir “Publicar en tienda”; también puedes hacerlo aquí.</div> : <div className="store-product-list">{products.map((product) => <label className="store-product-row" key={product.id}><span><strong>{product.name}</strong><small>{product.category} · {new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'CRC', maximumFractionDigits: 0 }).format(product.price)}</small></span><span className="store-publish-control"><input type="checkbox" checked={Boolean(product.published)} onChange={() => onToggleProduct(product.id)} /><span>{product.published ? 'Publicado' : 'Privado'}</span></span></label>)}</div>}
    </section>
    <section className="panel store-admin-panel full-span"><div className="panel-heading"><div><span className="eyebrow">PREPARAR ARCHIVO</span><h2>Importación de El Colono y clínicas</h2></div></div><p className="settings-copy">Sube el Excel o CSV propio de esta organización desde Inventario → Importar CSV / Excel. Se aceptan archivos de hasta 5,000 filas. No se cargan productos de demostración: el catálogo queda vacío hasta importar el archivo real.</p><div className="store-import-columns"><span>Nombre</span><span>SKU o código de barras</span><span>Precio e IVA</span><span>Categoría y presentación</span><span>Especie, si aplica</span><span>Publicar en tienda (opcional)</span></div><p className="store-admin-note">Cada clínica y El Colono tienen catálogos aislados. Los SKU pueden repetirse en organizaciones diferentes y no mezclan sus existencias.</p></section>
  </div>
}
