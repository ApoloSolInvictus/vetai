import { useCallback, useEffect, useState } from 'react'
import { displayOrderDate, listStoreOrders, orderStatusLabel, updateStoreOrderStatus, type StoreOrder, type StoreOrderStatus } from './storefrontData'

export default function StoreOrders({ storeId, isDemo }: { storeId: string; isDemo: boolean }) {
  const [orders, setOrders] = useState<StoreOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')

  const refresh = useCallback(async () => {
    if (isDemo) { setOrders([]); setLoading(false); return }
    setError('')
    try { setOrders(await listStoreOrders(storeId)) }
    catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar los pedidos.') }
    finally { setLoading(false) }
  }, [storeId, isDemo])

  useEffect(() => { setLoading(true); void refresh() }, [refresh])

  const changeStatus = async (order: StoreOrder, status: StoreOrderStatus) => {
    setBusyId(order.id)
    setError('')
    try { await updateStoreOrderStatus(order.id, status); await refresh() }
    catch (saveError) { setError(saveError instanceof Error ? saveError.message : 'No se pudo actualizar el pedido.') }
    finally { setBusyId('') }
  }

  return <section className="panel store-orders-panel">
    <div className="panel-heading"><div><span className="eyebrow">PEDIDOS DE CLIENTES</span><h2>Solicitudes de compra</h2></div><button className="marketplace-refresh" onClick={() => { setLoading(true); void refresh() }}>Actualizar</button></div>
    <p className="settings-copy">Los clientes envían solicitudes; confirma precio final, existencias, sucursal y entrega con cada persona. No se reserva ni descuenta inventario automáticamente.</p>
    {error && <div className="marketplace-message marketplace-error" role="alert">{error}</div>}
    {isDemo ? <div className="marketplace-empty-inline">Los pedidos están disponibles en una cuenta autenticada con una tienda publicada.</div> : loading ? <div className="marketplace-empty-inline">Cargando pedidos…</div> : orders.length === 0 ? <div className="marketplace-empty-inline">Aún no hay pedidos. Las solicitudes de clientes aparecerán aquí.</div> : <div className="store-order-list">{orders.map((order) => <article className="store-order-card" key={order.id}><div className="store-order-head"><div><span>{displayOrderDate(order)}</span><h3>{order.clientName}</h3><small>{order.clientEmail}{order.contact ? ` · ${order.contact}` : ''}</small></div><span className={`marketplace-order-status status-${order.status}`}>{orderStatusLabel[order.status]}</span></div><ul>{order.items.map((item) => <li key={item.productId}>{item.quantity} × {item.name}</li>)}</ul>{order.note && <p className="store-order-note">Nota: {order.note}</p>}{order.status === 'requested' && <div className="store-order-actions"><button disabled={busyId === order.id} onClick={() => { void changeStatus(order, 'accepted') }}>Aceptar y contactar</button><button disabled={busyId === order.id} onClick={() => { void changeStatus(order, 'rejected') }}>Marcar no disponible</button></div>}{order.status === 'accepted' && <div className="store-order-actions"><button disabled={busyId === order.id} onClick={() => { void changeStatus(order, 'fulfilled') }}>Marcar completado</button></div>}</article>)}</div>}
  </section>
}
