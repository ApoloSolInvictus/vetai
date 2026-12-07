import { useState, type FormEvent } from 'react'
import type { User } from 'firebase/auth'
import { readApiJson } from './api'
import type { AccountPath } from './Login'

export type ClinicRole = 'owner' | 'member'
export type OrganizationType = 'clinic' | 'store'
export type ClinicMembership = { clinicId: string; clinicName: string; role: ClinicRole; organizationType?: OrganizationType }

type ClinicAccessProps = {
  user: User
  initialMode: Extract<AccountPath, 'clinic' | 'join' | 'store'>
  initialClinicName: string
  initialInviteCode?: string
  initialError?: string
  onConnected: (membership: ClinicMembership, inviteCode?: string) => void
  onLogout: () => void | Promise<void>
}

export default function ClinicAccess({ user, initialMode, initialClinicName, initialInviteCode = '', initialError = '', onConnected, onLogout }: ClinicAccessProps) {
  const [mode] = useState<Extract<AccountPath, 'clinic' | 'join' | 'store'>>(initialMode)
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
      const response = await fetch('/api/clinics', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'clinic' || mode === 'store'
          ? { action: 'create', clinicName, organizationType: mode === 'store' ? 'store' : 'clinic' }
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
      <h1>{mode === 'join' ? 'Únete a una organización' : mode === 'store' ? 'Configura tu tienda' : 'Configura tu clínica'}</h1>
      <p>{mode === 'join' ? 'Ingresa el código privado de invitación para unirte al equipo de una clínica o tienda.' : mode === 'store' ? 'Esta cuenta administrará un catálogo comercial separado para El Colono u otra tienda.' : 'Tu ruta es clínica / administración. Indica el nombre del espacio que vas a administrar.'}</p>
      <form className="clinic-access-form" onSubmit={(event) => { void submit(event) }}>
        {mode !== 'join'
          ? <><label className="form-field">{mode === 'store' ? 'Nombre de la tienda' : 'Nombre de la clínica'}<input value={clinicName} onChange={(event) => setClinicName(event.target.value)} minLength={2} maxLength={80} required placeholder={mode === 'store' ? 'Ej. El Colono' : 'Ej. Clínica Veterinaria Central'} /></label><div className="clinic-access-note">Al crearla, tu cuenta será propietaria y administradora. Luego podrás invitar al equipo desde Configuración → Acceso compartido.</div></>
          : <label className="form-field">Código de invitación<input value={joinCode} onChange={(event) => setJoinCode(event.target.value.toUpperCase())} minLength={35} maxLength={35} required autoCapitalize="characters" autoComplete="off" placeholder="OV- seguido del código" /></label>}
        {mode === 'join' && <div className="clinic-access-note">Pídele el código a la persona propietaria de la clínica o tienda. Es una invitación privada; quien lo tenga podrá unirse hasta que la organización lo renueve.</div>}
        {error && <div className="login-message login-error" role="alert">{error}</div>}
        <button className="login-submit" type="submit" disabled={busy}>{busy ? 'Conectando…' : mode === 'join' ? 'Unirme a la organización' : mode === 'store' ? 'Crear tienda y generar invitación' : 'Crear clínica y generar invitación'}<span>→</span></button>
      </form>
      <button className="clinic-access-logout" onClick={() => { void onLogout() }}>Cerrar sesión</button>
    </section>
  </main>
}
