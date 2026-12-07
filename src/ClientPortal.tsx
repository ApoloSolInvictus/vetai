import { useEffect, useMemo, useState } from 'react'
import type { User } from 'firebase/auth'
import {
  cancelClientStoreOrder, createStoreOrder, displayOrderDate, listActiveStorefronts,
  listClientStoreOrders, listStoreProducts, orderStatusLabel,
  type StoreOrder, type StoreProduct, type Storefront,
} from './storefrontData'

const crc = (amount: number) => new Intl.NumberFormat('es-CR', { style: 'currency', currency: 'CRC', maximumFractionDigits: 0 }).format(amount)

export default function ClientPortal({ user, displayName, onLogout }: { user: User; displayName: string; onLogout: () => void | Promise<void> }) {
  const [stores, setStores] = useState<Storefront[]>([])
  const [storeId, setStoreId] = useState('')
  const [products, setProducts] = useState<StoreProduct[]>([])
  const [orders, setOrders] = useState<StoreOrder[]>([])
  const [cart, setCart] = useState<Record<string, number>>({})
  const [tab, setTab] = useState<'catalog' | 'cart' | 'orders'>('catalog')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('Todas')
  const [contact, setContact] = useState('')
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(true)
  const [productsLoading, setProductsLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const selectedStore = stores.find((store) => store.id === storeId)
  const cartLines = products.filter((product) => (cart[product.id] ?? 0) > 0)
  const cartCount = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0)
  const estimatedTotal = cartLines.reduce((sum, product) => {
    const subtotal = product.price * cart[product.id]
    return sum + subtotal + Math.round(subtotal * product.ivaRate / 100)
  }, 0)
  const categories = useMemo(() => ['Todas', ...new Set(products.map((product) => product.category).filter(Boolean))], [products])
  const visibleProducts = products.filter((product) =>
    (category === 'Todas' || product.category === category)
    && `${product.name} ${product.brand ?? ''} ${product.presentation ?? ''} ${product.species ?? ''} ${product.category}`.toLocaleLowerCase('es').includes(search.trim().toLocaleLowerCase('es')),
  )

  const refreshOrders = async () => {
    setOrders(await listClientStoreOrders(user.uid))
  }

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    Promise.all([listActiveStorefronts(), listClientStoreOrders(user.uid)]).then(([nextStores, nextOrders]) => {
      if (cancelled) return
      setStores(nextStores)
      setOrders(nextOrders)
      const saved = localStorage.getItem(`openvet-client-store-${user.uid}`)
      const selected = nextStores.find((store) => store.id === saved) ?? nextStores[0]
      setStoreId(selected?.id ?? '')
    }).catch((loadError) => {
      if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'No se pudo cargar la tienda. Revisa las reglas de Firestore.')
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [user.uid])

  useEffect(() => {
    if (!storeId) { setProducts([]); return }
    let cancelled = false
    setProductsLoading(true)
    setError('')
    listStoreProducts(storeId).then((nextProducts) => {
      if (!cancelled) setProducts(nextProducts)
    }).catch((loadError) => {
      if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'No se pudo cargar el catálogo de esta tienda.')
    }).finally(() => { if (!cancelled) setProductsLoading(false) })
    return () => { cancelled = true }
  }, [storeId])

  const chooseStore = (nextId: string) => {
    setStoreId(nextId)
    setCart({})
    setCategory('Todas')
    try { localStorage.setItem(`openvet-client-store-${user.uid}`, nextId) } catch { /* Keep this selection for the current session. */ }
  }

  const placeOrder = async () => {
    if (!selectedStore || cartLines.length === 0) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await createStoreOrder({
        storeId: selectedStore.id,
        clientUid: user.uid,
        clientName: displayName || user.displayName || 'Cliente Open Vet',
        clientEmail: user.email || '',
        contact: contact.trim(),
        note: note.trim(),
        items: cartLines.map((product) => ({ productId: product.id, name: product.name, quantity: cart[product.id] })),
      })
      setCart({})
      setNote('')
      await refreshOrders()
      setTab('orders')
      setMessage('Pedido enviado. La tienda confirmará disponibilidad, precio final e instrucciones de entrega o retiro.')
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'No se pudo enviar el pedido. Inténtalo de nuevo.')
    } finally { setBusy(false) }
  }

  const cancelOrder = async (order: StoreOrder) => {
    if (order.status !== 'requested') return
    try {
      await cancelClientStoreOrder(order.id)
      await refreshOrders()
    } catch (cancelError) {
      setError(cancelError instanceof Error ? cancelError.message : 'No se pudo cancelar el pedido.')
    }
  }

  return <main className="marketplace-page">
    <header className="marketplace-header"><div className="clinic-access-brand"><span>🐾</span><strong>Open Vet</strong></div><div className="marketplace-account"><span>{displayName || user.displayName || user.email}</span><button className="clinic-access-logout" onClick={() => { void onLogout() }}>Cerrar sesión</button></div></header>
    <section className="marketplace-main">
      <div className="marketplace-intro"><div><span className="eyebrow">PORTAL DE CLIENTES</span><h1>Hola, {displayName || user.displayName || 'bienvenido'}.</h1><p>Elige una tienda, revisa su catálogo y envía un pedido para que confirmen existencias y entrega.</p></div><span className="marketplace-paw">🐾</span></div>
      <div className="marketplace-store-select"><label htmlFor="marketplace-store">Tienda o clínica</label><select id="marketplace-store" value={storeId} onChange={(event) => chooseStore(event.target.value)} disabled={loading || stores.length === 0}><option value="">{loading ? 'Cargando tiendas…' : 'No hay tiendas publicadas todavía'}</option>{stores.map((store) => <option key={store.id} value={store.id}>{store.storeName}{store.organizationType === 'store' ? ' · Tienda' : ' · Clínica'}</option>)}</select></div>
      <nav className="marketplace-tabs" aria-label="Secciones de cliente"><button className={tab === 'catalog' ? 'marketplace-tab-active' : ''} onClick={() => setTab('catalog')}>Catálogo</button><button className={tab === 'cart' ? 'marketplace-tab-active' : ''} onClick={() => setTab('cart')}>Carrito <span>{cartCount}</span></button><button className={tab === 'orders' ? 'marketplace-tab-active' : ''} onClick={() => setTab('orders')}>Mis pedidos <span>{orders.length}</span></button></nav>
      {error && <div className="marketplace-message marketplace-error" role="alert">{error}</div>}
      {message && <div className="marketplace-message" role="status">{message}</div>}

      {!loading && stores.length === 0 && <section className="marketplace-empty"><span>🏪</span><h2>La tienda estará aquí</h2><p>Cuando El Colono o una clínica publique su catálogo, podrás elegirla en esta pantalla.</p></section>}
      {tab === 'catalog' && stores.length > 0 && <>
        <div className="marketplace-toolbar"><label className="marketplace-search"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar producto, marca o especie" /></label><select aria-label="Filtrar por categoría" value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></div>
        {productsLoading ? <div className="marketplace-empty">Cargando catálogo…</div> : visibleProducts.length ? <div className="marketplace-products">{visibleProducts.map((product) => <article className="marketplace-product-card" key={product.id}><div className="marketplace-product-art">{product.category.toLocaleLowerCase('es').includes('alimento') ? '🥣' : product.species?.toLocaleLowerCase('es').includes('caballo') ? '🐎' : '🐾'}</div><div className="marketplace-product-info"><span className="marketplace-category">{product.category || 'Producto veterinario'}</span><h2>{product.name}</h2><p>{[product.brand, product.presentation, product.species].filter(Boolean).join(' · ') || product.unit || 'Consulta los detalles con la tienda'}</p><strong>{crc(product.price)} <small>+ IVA {product.ivaRate}%</small></strong><span className={product.available ? 'marketplace-stock' : 'marketplace-stock marketplace-out'}>{product.available ? 'Disponibilidad por confirmar' : 'Consultar disponibilidad'}</span></div><button className="marketplace-add" disabled={!product.available} onClick={() => setCart((current) => ({ ...current, [product.id]: Math.min(99, (current[product.id] || 0) + 1) }))}>{product.available ? 'Agregar al carrito' : 'Agotado'}</button></article>)}</div> : <div className="marketplace-empty"><span>📦</span><h2>{selectedStore?.storeName} aún no tiene productos publicados</h2><p>La tienda administra el catálogo desde Inventario y elige qué productos mostrar aquí.</p></div>}
      </>}

      {tab === 'cart' && <section className="marketplace-order-panel"><div className="marketplace-panel-title"><div><span className="eyebrow">{selectedStore?.storeName || 'TIENDA'}</span><h2>Tu carrito</h2></div><strong>{cartCount} productos</strong></div>{cartLines.length === 0 ? <p className="marketplace-empty-inline">Tu carrito está vacío. Agrega productos del catálogo para preparar un pedido.</p> : <><div className="marketplace-cart-lines">{cartLines.map((product) => <div className="marketplace-cart-line" key={product.id}><div><strong>{product.name}</strong><span>{crc(product.price)} · IVA {product.ivaRate}%</span></div><div className="marketplace-quantity"><button aria-label={`Quitar una unidad de ${product.name}`} onClick={() => setCart((current) => ({ ...current, [product.id]: Math.max(0, (current[product.id] || 0) - 1) }))}>−</button><strong>{cart[product.id]}</strong><button aria-label={`Agregar una unidad de ${product.name}`} onClick={() => setCart((current) => ({ ...current, [product.id]: Math.min(99, (current[product.id] || 0) + 1) }))}>+</button><button className="marketplace-remove" onClick={() => setCart((current) => ({ ...current, [product.id]: 0 }))}>Quitar</button></div></div>)}</div><div className="marketplace-estimate"><span>Estimado con IVA configurado</span><strong>{crc(estimatedTotal)}</strong><small>La tienda confirmará el precio y los impuestos aplicables antes de preparar el pedido.</small></div><div className="marketplace-checkout-fields"><label>Teléfono u otro contacto <input value={contact} onChange={(event) => setContact(event.target.value)} placeholder="Opcional" maxLength={100} /></label><label>Nota para la tienda <textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Ej. Sucursal o instrucciones para contactar" maxLength={500} /></label></div><button className="marketplace-submit" disabled={busy || !selectedStore} onClick={() => { void placeOrder() }}>{busy ? 'Enviando…' : 'Enviar pedido para confirmar'}</button><p className="marketplace-disclaimer">Esto no es una compra pagada. No se reserva inventario ni se procesa pago en línea.</p></>}</section>}

      {tab === 'orders' && <section className="marketplace-order-panel"><div className="marketplace-panel-title"><div><span className="eyebrow">SEGUIMIENTO</span><h2>Mis pedidos</h2></div><button className="marketplace-refresh" onClick={() => { void refreshOrders() }}>Actualizar</button></div>{orders.length === 0 ? <p className="marketplace-empty-inline">Todavía no has enviado pedidos.</p> : <div className="marketplace-orders">{orders.map((order) => <article className="marketplace-order-card" key={order.id}><div className="marketplace-order-card-head"><div><span>{order.storeId === selectedStore?.id ? selectedStore.storeName : stores.find((store) => store.id === order.storeId)?.storeName || 'Tienda veterinaria'}</span><strong>Pedido {order.id.slice(0, 8).toUpperCase()}</strong></div><span className={`marketplace-order-status status-${order.status}`}>{orderStatusLabel[order.status]}</span></div><p>{displayOrderDate(order)} · {order.items.reduce((sum, item) => sum + item.quantity, 0)} unidades solicitadas</p><ul>{order.items.map((item) => <li key={item.productId}>{item.quantity} × {item.name}</li>)}</ul>{order.note && <small>Nota: {order.note}</small>}{order.status === 'requested' && <button className="marketplace-refresh" onClick={() => { void cancelOrder(order) }}>Cancelar solicitud</button>}</article>)}</div>}</section>}
      <footer className="marketplace-footer">Open Vet · Costa Rica · Pedidos sujetos a confirmación de la tienda.</footer>
    </section>
  </main>
}
