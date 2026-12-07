import type { User } from 'firebase/auth'

export default function ClientPortal({ user, displayName, onLogout }: { user: User; displayName: string; onLogout: () => void | Promise<void> }) {
  return <main className="clinic-access-page">
    <section className="clinic-access-card client-portal-card">
      <div className="clinic-access-brand"><span>🐾</span><strong>Open Vet</strong></div>
      <span className="eyebrow">CUENTA DE CLIENTE · {user.email || ''}</span>
      <h1>Hola, {displayName || user.displayName || 'bienvenido'}.</h1>
      <p>Tu cuenta de cliente está lista y separada del espacio de trabajo de las clínicas. Cuando una clínica habilite la vinculación de clientes, aquí podrás consultar la información que comparta contigo.</p>
      <div className="client-portal-info"><strong>¿Buscas atención para tu animal?</strong><span>Contacta directamente a tu clínica veterinaria para agendar una cita o compartir tu correo con el equipo.</span></div>
      <button className="clinic-access-logout" onClick={() => { void onLogout() }}>Cerrar sesión</button>
    </section>
  </main>
}
