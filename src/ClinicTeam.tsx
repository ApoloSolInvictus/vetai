import { useEffect, useState } from 'react'
import { firebaseAuth } from './firebase'
import { readApiJson } from './api'

type TeamMember = { uid: string; email: string; displayName: string; role: 'owner' | 'member'; joinedAt: string }

export default function ClinicTeam({ clinicId, role, initialInviteCode = '' }: { clinicId: string; role: 'owner' | 'member'; initialInviteCode?: string }) {
  const [members, setMembers] = useState<TeamMember[]>([])
  const [inviteCode, setInviteCode] = useState(initialInviteCode)
  const [loading, setLoading] = useState(role === 'owner')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const loadMembers = async () => {
    const user = firebaseAuth?.currentUser
    if (!user || role !== 'owner') return
    setLoading(true)
    setError('')
    try {
      const token = await user.getIdToken()
      const response = await fetch(`/api/clinics?clinicId=${encodeURIComponent(clinicId)}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      const payload = await readApiJson<{ members?: TeamMember[] }>(response)
      setMembers(payload.members || [])
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'No se pudo cargar el equipo de la clínica.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadMembers() }, [clinicId, role])

  const rotateInvite = async () => {
    const user = firebaseAuth?.currentUser
    if (!user) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const token = await user.getIdToken()
      const response = await fetch('/api/clinics', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'rotateInvite', clinicId }),
      })
      const payload = await readApiJson<{ inviteCode?: string }>(response)
      if (!payload.inviteCode) throw new Error('El servidor no devolvió el código de invitación.')
      setInviteCode(payload.inviteCode)
      setMessage('Código nuevo creado. El código anterior ya no permite unirse.')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'No se pudo generar el código.')
    } finally {
      setBusy(false)
    }
  }

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteCode)
      setMessage('Código copiado. Compártelo solo con el equipo de esta clínica.')
      setError('')
    } catch {
      setMessage('Selecciona y copia el código para compartirlo de forma segura.')
    }
  }

  const removeMember = async (member: TeamMember) => {
    if (!window.confirm(`¿Quitar a ${member.email || member.displayName} de esta clínica? Perderá acceso al espacio compartido.`)) return
    const user = firebaseAuth?.currentUser
    if (!user) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const token = await user.getIdToken()
      const response = await fetch('/api/clinics', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'removeMember', clinicId, memberUid: member.uid }),
      })
      await readApiJson<{ removed: boolean }>(response)
      setMessage('La cuenta ya no tiene acceso a esta clínica.')
      await loadMembers()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'No se pudo quitar la cuenta.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="panel settings-panel full-span">
    <div className="panel-heading"><div><span className="eyebrow">EQUIPO</span><h2>Acceso compartido</h2></div><span className="local-chip"><i /> {members.length || (role === 'member' ? 'Miembro' : 'Cuentas')}</span></div>
    {role === 'owner' ? <>
      <p className="settings-copy">Comparte un código de invitación con las personas que deben entrar a esta clínica. El código es reutilizable y funciona hasta que se genere uno nuevo; al renovarlo, el anterior queda revocado.</p>
      <div className="clinic-invite-actions"><button className="button button-outline" onClick={() => { void rotateInvite() }} disabled={busy}>{busy ? 'Procesando…' : inviteCode ? 'Renovar código de invitación' : 'Generar código de invitación'}</button>{inviteCode && <button className="button button-secondary" onClick={() => { void copyInvite() }}>Copiar código</button>}</div>
      {inviteCode && <div className="clinic-invite-code"><span>Comparte este código en privado</span><code>{inviteCode}</code></div>}
      {loading && <p className="settings-copy">Cargando miembros…</p>}
      {!loading && members.length > 0 && <div className="clinic-members-list">{members.map((member) => <div className="clinic-member-row" key={member.uid}><span className="clinic-member-avatar">{(member.displayName || member.email || '?').slice(0, 1).toUpperCase()}</span><div><strong>{member.displayName || 'Cuenta Open Vet'}</strong><span>{member.email}</span></div><span className="clinic-member-role">{member.role === 'owner' ? 'Propietario' : 'Miembro'}</span>{member.role !== 'owner' && <button className="small-action" disabled={busy} onClick={() => { void removeMember(member) }}>Quitar acceso</button>}</div>)}</div>}
    </> : <p className="settings-copy">Tu cuenta es miembro de esta clínica. La persona propietaria puede administrar invitaciones y accesos.</p>}
    {error && <div className="hacienda-message hacienda-error" role="alert">{error}</div>}
    {message && <div className="hacienda-message hacienda-success" role="status">{message}</div>}
  </section>
}
