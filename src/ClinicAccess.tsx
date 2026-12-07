import { useState, type FormEvent } from 'react'
import type { User } from 'firebase/auth'
import { readApiJson } from './api'

export type ClinicRole = 'owner' | 'member'
export type ClinicMembership = { clinicId: string; clinicName: string; role: ClinicRole }

type ClinicAccessProps = {
  user: User
  initialClinicName: string
  initialInviteCode?: string
  initialError?: string
  onConnected: (membership: ClinicMembership, inviteCode?: string) => void
  onClientRegistered: (displayName: string) => void
  onLogout: () => void | Promise<void>
}

export default function ClinicAccess({ user, initialClinicName, initialInviteCode = '', initialError = '', onConnected, onClientRegistered, onLogout }: ClinicAccessProps) {
  const [mode, setMode] = useState<'create' | 'join' | 'client'>(initialInviteCode ? 'join' : 'client')
  const [clinicName, setClinicName] = useState(initialClinicName)
  const [joinCode, setJoinCode] = useState(initialInviteCode)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initialError)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const token = await user.getIdToken()
      if (mode === 'client') {
        const response = await fetch('/api/clinics', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'createClient', displayName: user.displayName || user.email?.split('@')[0] || 'Cliente Open Vet' }),
        })
        const payload = await readApiJson<{ accountType?: string; displayName?: string }>(response)
        if (payload.accountType !== 'client') throw new Error('No se pudo crear el perfil de cliente.')
        onClientRegistered(payload.displayName || user.displayName || 'Cliente Open Vet')
        return
      }
      const response = await fetch('/api/clinics', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'create'
          ? { action: 'create', clinicName }
          : { action: 'join', joinCode }),
      })
      const payload = await readApiJson<{ membership?: ClinicMembership; inviteCode?: string }>(response)
      if (!payload.membership) throw new Error('El servidor no devolvió la membresía de clínica.')
      onConnected(payload.membership, payload.inviteCode)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'No se pudo conectar la cuenta con la clínica.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="clinic-access-page">
    <section className="clinic-access-card">
      <div className="clinic-access-brand"><span>🐾</span><strong>Open Vet</strong></div>
      <span className="eyebrow">CUENTA {user.email ? `· ${user.email}` : ''}</span>
      <h1>¿Qué tipo de cuenta quieres crear?</h1>
      <p>Elige cómo usarás Open Vet: crea una cuenta de cliente, crea una clínica como administrador o únete a una clínica con invitación.</p>
      <div className="clinic-access-tabs"><button type="button" className={mode === 'client' ? 'clinic-access-tab-active' : ''} onClick={() => { setMode('client'); setError('') }}>Crear cliente</button><button type="button" className={mode === 'create' ? 'clinic-access-tab-active' : ''} onClick={() => { setMode('create'); setError('') }}>Crear clínica (admin)</button><button type="button" className={mode === 'join' ? 'clinic-access-tab-active' : ''} onClick={() => { setMode('join'); setError('') }}>Unirme con código</button></div>
      <form className="clinic-access-form" onSubmit={(event) => { void submit(event) }}>
        {mode === 'create'
          ? <><label className="form-field">Nombre de la clínica<input value={clinicName} onChange={(event) => setClinicName(event.target.value)} minLength={2} maxLength={80} required placeholder="Ej. Clínica Veterinaria Central" /></label><div className="clinic-access-note">Al crearla, tu cuenta será propietaria y administradora. Luego podrás invitar al equipo desde Configuración → Acceso compartido.</div></>
          : mode === 'join' ? <label className="form-field">Código de invitación<input value={joinCode} onChange={(event) => setJoinCode(event.target.value.toUpperCase())} minLength={35} maxLength={35} required autoCapitalize="characters" autoComplete="off" placeholder="OV- seguido del código" /></label>
            : <div className="clinic-access-note">Tu acceso de cliente queda separado de las fichas y operaciones internas de cualquier clínica. La clínica podrá vincularte más adelante.</div>}
        {mode === 'join' && <div className="clinic-access-note">Pídele el código a la persona propietaria de la clínica. Es una invitación privada; quien lo tenga podrá unirse hasta que la clínica lo renueve.</div>}
        {error && <div className="login-message login-error" role="alert">{error}</div>}
        <button className="login-submit" type="submit" disabled={busy}>{busy ? 'Conectando…' : mode === 'create' ? 'Crear clínica y generar invitación' : mode === 'join' ? 'Unirme a la clínica' : 'Crear cuenta de cliente'}<span>→</span></button>
      </form>
      <button className="clinic-access-logout" onClick={() => { void onLogout() }}>Cerrar sesión</button>
    </section>
  </main>
}
