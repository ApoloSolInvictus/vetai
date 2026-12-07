import { useState, type FormEvent } from 'react'
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth'
import { firebaseAuth, firebaseReady } from './firebase'

export const pendingClinicInviteKey = 'openvet-pending-clinic-invite'
export const pendingAccountPathKey = 'openvet-pending-account-path'
export type AccountPath = 'client' | 'clinic' | 'join' | 'store'
export const accountPathStorageKey = (uid: string) => `openvet-account-path-${uid}`

export const isAccountPath = (value: string | null): value is AccountPath => value === 'client' || value === 'clinic' || value === 'join' || value === 'store'

type LoginProps = { onDemo: (clinic: string) => void; initialClinic: string }
type Mode = 'login' | 'register'

const friendlyError = (error: unknown) => {
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : ''
  const errors: Record<string, string> = {
    'auth/invalid-email': 'Revisa el formato del correo electrónico.',
    'auth/invalid-credential': 'El correo o la contraseña no son correctos.',
    'auth/invalid-password': 'La contraseña no cumple los requisitos de la cuenta.',
    'auth/invalid-login-credentials': 'El correo o la contraseña no son correctos.',
    'auth/user-not-found': 'No encontramos una cuenta con ese correo. Puedes crearla si es tu primera vez.',
    'auth/user-disabled': 'Esta cuenta está desactivada. Contacta al administrador de tu clínica.',
    'auth/email-already-in-use': 'Ya existe una cuenta con ese correo. Inicia sesión.',
    'auth/weak-password': 'La contraseña debe tener al menos 6 caracteres.',
    'auth/operation-not-allowed': 'Ese método de acceso aún no está habilitado en Firebase.',
    'auth/popup-closed-by-user': 'Se cerró la ventana de Google antes de completar el acceso.',
    'auth/popup-blocked': 'El navegador bloqueó la ventana de Google. Permite las ventanas emergentes e inténtalo de nuevo.',
    'auth/cancelled-popup-request': 'Ya hay una ventana de Google abierta. Complétala o ciérrala para volver a intentar.',
    'auth/too-many-requests': 'Hubo varios intentos. Espera un momento e inténtalo de nuevo.',
    'auth/unauthorized-domain': 'Este dominio no está autorizado en Firebase Authentication.',
    'auth/network-request-failed': 'No se pudo conectar con Firebase. Revisa tu conexión e inténtalo de nuevo.',
    'auth/account-exists-with-different-credential': 'Ya existe una cuenta con ese correo. Prueba el método con el que te registraste.',
  }
  return errors[code] ?? 'No se pudo completar el acceso. Inténtalo de nuevo o contacta al administrador de tu clínica.'
}

const stageAccountPath = (path: AccountPath, code: string) => {
  try {
    sessionStorage.setItem(pendingAccountPathKey, path)
    const normalized = code.trim().toUpperCase()
    if (path === 'join' && normalized) sessionStorage.setItem(pendingClinicInviteKey, normalized)
    else sessionStorage.removeItem(pendingClinicInviteKey)
  } catch {
    // Authentication should still work if browser storage is unavailable.
  }
}

const clearStagedAccountPath = () => {
  try {
    sessionStorage.removeItem(pendingClinicInviteKey)
    sessionStorage.removeItem(pendingAccountPathKey)
  } catch { /* Nothing else depends on browser storage. */ }
}

export default function Login({ onDemo, initialClinic }: LoginProps) {
  const [mode, setMode] = useState<Mode>('login')
  const [busy, setBusy] = useState(false)
  const [resetBusy, setResetBusy] = useState(false)
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [accountPath, setAccountPath] = useState<AccountPath>(() => {
    try {
      const saved = localStorage.getItem('openvet-last-account-path')
      return isAccountPath(saved) ? saved : 'client'
    } catch { return 'client' }
  })
  const [inviteCode, setInviteCode] = useState('')
  const demoClinic = initialClinic || 'Clínica Open Vet'

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setMessage('')

    if (mode === 'register' && password !== confirmPassword) {
      setError('Las contraseñas no coinciden. Revísalas e inténtalo de nuevo.')
      return
    }
    if (accountPath === 'join' && !inviteCode.trim()) {
      setError('Escribe el código de invitación de tu clínica antes de continuar.')
      return
    }
    if (!firebaseAuth || !firebaseReady) {
      setError('El acceso con Firebase no está configurado. Puedes entrar al demo mientras se completa la configuración.')
      return
    }

    setBusy(true)
    stageAccountPath(accountPath, inviteCode)
    try {
      if (mode === 'register') {
        const result = await createUserWithEmailAndPassword(firebaseAuth, email.trim(), password)
        if (displayName.trim()) await updateProfile(result.user, { displayName: displayName.trim() })
      } else {
        await signInWithEmailAndPassword(firebaseAuth, email.trim(), password)
      }
    } catch (authError) {
      clearStagedAccountPath()
      setError(friendlyError(authError))
    } finally {
      setBusy(false)
    }
  }

  const signInGoogle = async () => {
    setError('')
    setMessage('')
    if (accountPath === 'join' && !inviteCode.trim()) {
      setError('Escribe el código de invitación de tu clínica antes de continuar.')
      return
    }
    if (!firebaseAuth || !firebaseReady) {
      setError('El acceso con Firebase no está configurado. Puedes entrar al demo mientras se completa la configuración.')
      return
    }

    setBusy(true)
    stageAccountPath(accountPath, inviteCode)
    try {
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      await signInWithPopup(firebaseAuth, provider)
    } catch (authError) {
      clearStagedAccountPath()
      setError(friendlyError(authError))
    } finally {
      setBusy(false)
    }
  }

  const resetPassword = async () => {
    setError('')
    setMessage('')
    if (!email.trim()) {
      setError('Escribe tu correo electrónico para enviarte el enlace de recuperación.')
      return
    }
    if (!firebaseAuth || !firebaseReady) {
      setError('La recuperación de contraseña estará disponible cuando Firebase esté configurado.')
      return
    }

    setResetBusy(true)
    try {
      await sendPasswordResetEmail(firebaseAuth, email.trim())
      setMessage('Si existe una cuenta con ese correo, recibirás un enlace para cambiar la contraseña.')
    } catch (authError) {
      setError(friendlyError(authError))
    } finally {
      setResetBusy(false)
    }
  }

  const switchMode = () => {
    setMode((current) => current === 'login' ? 'register' : 'login')
    setPassword('')
    setConfirmPassword('')
    setError('')
    setMessage('')
  }

  return <main className="login-page">
    <section className="login-story" aria-label="Open Vet para clínicas veterinarias">
      <div className="login-brand"><span className="login-brand-mark" aria-hidden="true">🐾</span><span>Open Vet</span><i>GESTIÓN VETERINARIA</i></div>
      <div className="login-story-copy"><span className="login-kicker"><i /> TU CLÍNICA, MÁS CERCA</span><h1>Todo el cuidado<br />en un solo lugar.</h1><p>Agenda, historiales, vacunas y seguimiento para cada especie que llega a tu clínica.</p><div className="login-species" aria-label="Atención para distintas especies"><span>🐕</span><span>🐈</span><span>🐎</span><span>🦜</span><span>🐄</span><span>🐢</span><small>y muchos más</small></div></div>
      <div className="login-story-footer"><span>Diseñado para la atención veterinaria en Costa Rica.</span><span>Open Vet</span></div>
      <div className="login-orbit orbit-one" /><div className="login-orbit orbit-two" /><div className="login-orbit orbit-three" />
    </section>
    <section className="login-side" aria-labelledby="login-title"><div className="login-card">
      <div className="login-mobile-brand"><span aria-hidden="true">🐾</span><strong>Open Vet</strong></div>
      <span className="login-card-kicker">BIENVENIDO A OPEN VET</span>
      <h2 id="login-title">{mode === 'login' ? 'Inicia sesión' : 'Crea tu cuenta'}</h2>
      <p className="login-intro">Primero elige tu tipo de acceso. Después puedes entrar o crear tu cuenta con correo o Google/Gmail.</p>

      <div className="login-path-options" role="radiogroup" aria-label="Elige la ruta de acceso">
        <button className={`login-path-option${accountPath === 'client' ? ' login-path-option-active' : ''}`} type="button" role="radio" aria-checked={accountPath === 'client'} onClick={() => { setAccountPath('client'); setError(''); try { localStorage.setItem('openvet-last-account-path', 'client') } catch { /* Selection still applies for this visit. */ } }} disabled={busy || resetBusy}>
          <strong>Cliente</strong><span>Cuenta personal, separada del espacio de la clínica.</span>
        </button>
        <button className={`login-path-option${accountPath === 'clinic' ? ' login-path-option-active' : ''}`} type="button" role="radio" aria-checked={accountPath === 'clinic'} onClick={() => { setAccountPath('clinic'); setError(''); setInviteCode(''); try { localStorage.setItem('openvet-last-account-path', 'clinic') } catch { /* Selection still applies for this visit. */ } }} disabled={busy || resetBusy}>
          <strong>Clínica / administrador</strong><span>Crear o administrar el espacio de una clínica.</span>
        </button>
        <button className={`login-path-option${accountPath === 'store' ? ' login-path-option-active' : ''}`} type="button" role="radio" aria-checked={accountPath === 'store'} onClick={() => { setAccountPath('store'); setError(''); setInviteCode(''); try { localStorage.setItem('openvet-last-account-path', 'store') } catch { /* Selection still applies for this visit. */ } }} disabled={busy || resetBusy}>
          <strong>Tienda / proveedor</strong><span>Crear el espacio de El Colono u otra tienda.</span>
        </button>
        <button className={`login-path-option${accountPath === 'join' ? ' login-path-option-active' : ''}`} type="button" role="radio" aria-checked={accountPath === 'join'} onClick={() => { setAccountPath('join'); setError(''); try { localStorage.setItem('openvet-last-account-path', 'join') } catch { /* Selection still applies for this visit. */ } }} disabled={busy || resetBusy}>
          <strong>Unirme con invitación</strong><span>Entrar al equipo con el código privado de la clínica.</span>
        </button>
      </div>

      {accountPath === 'join' && <label className="login-path-invite">Código de invitación<input name="inviteCode" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={35} placeholder="OV-…" value={inviteCode} onChange={(event) => setInviteCode(event.target.value.toUpperCase())} disabled={busy || resetBusy} required /></label>}

      <button className="google-button" type="button" onClick={() => { void signInGoogle() }} disabled={!firebaseReady || busy || resetBusy}>
        <span className="google-g" aria-hidden="true">G</span>{busy ? 'Conectando con Google…' : mode === 'login' ? 'Continuar con Google / Gmail' : 'Registrarse con Google / Gmail'}
      </button>
      <div className="login-separator"><span /> <small>o usa tu correo</small> <span /></div>

      <form className="login-form" onSubmit={(event) => { void submit(event) }}>
        {mode === 'register' && <label htmlFor="login-name">Nombre completo<input id="login-name" name="displayName" autoComplete="name" maxLength={80} placeholder="Tu nombre" value={displayName} onChange={(event) => setDisplayName(event.target.value)} required disabled={busy || resetBusy} /></label>}
        <label htmlFor="login-email">Correo electrónico<input id="login-email" name="email" type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="email" placeholder="nombre@gmail.com" value={email} onChange={(event) => setEmail(event.target.value)} required disabled={busy || resetBusy} /></label>
        <label htmlFor="login-password">Contraseña
          <span className="password-field"><input id="login-password" name="password" type={passwordVisible ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="Mínimo 6 caracteres" minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} required disabled={busy || resetBusy} /><button className="password-toggle" type="button" onClick={() => setPasswordVisible((visible) => !visible)} aria-label={passwordVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={passwordVisible} disabled={busy || resetBusy}>{passwordVisible ? 'Ocultar' : 'Mostrar'}</button></span>
        </label>
        {mode === 'register' && <label htmlFor="login-confirm-password">Confirma tu contraseña<input id="login-confirm-password" name="confirmPassword" type={passwordVisible ? 'text' : 'password'} autoComplete="new-password" placeholder="Escribe la contraseña otra vez" minLength={6} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required disabled={busy || resetBusy} /></label>}
        {mode === 'login' && <button className="forgot-link" type="button" onClick={() => { void resetPassword() }} disabled={busy || resetBusy}>{resetBusy ? 'Enviando enlace…' : '¿Olvidaste tu contraseña?'}</button>}
        {error && <div className="login-message login-error" role="alert">{error}</div>}
        {message && <div className="login-message login-success" role="status">{message}</div>}
        <button className="login-submit" type="submit" disabled={!firebaseReady || busy || resetBusy}>{busy ? 'Conectando…' : mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}<span aria-hidden="true">→</span></button>
      </form>

      <div className="login-switch">{mode === 'login' ? '¿Primera vez en Open Vet?' : '¿Ya tienes una cuenta?'} <button type="button" onClick={switchMode} disabled={busy || resetBusy}>{mode === 'login' ? 'Crea tu cuenta' : 'Inicia sesión'}</button></div>
      <div className="login-demo-divider"><span /> <small>¿Solo quieres conocer la app?</small> <span /></div>
      <button className="demo-login" type="button" onClick={() => { clearStagedAccountPath(); onDemo(demoClinic) }}>Entrar al modo de demostración</button>
      {!firebaseReady && <div className="firebase-hint"><span aria-hidden="true">ⓘ</span><p>El acceso con correo y Google aún no está configurado. El demo funciona sin iniciar sesión.</p></div>}
      <div className="login-terms">La ruta de clínica requiere autorización; los clientes no acceden a historiales ni operaciones clínicas.</div>
    </div><span className="login-support">¿Necesitas ayuda? <a href="mailto:soporte@vetai.app">Contacta soporte</a></span></section>
  </main>
}

export function AccountPathPrompt({ onSelect }: { onSelect: (path: AccountPath) => void }) {
  return <main className="clinic-access-page"><section className="clinic-access-card">
    <div className="clinic-access-brand"><span>🐾</span><strong>Open Vet</strong></div>
    <span className="eyebrow">SESIÓN YA INICIADA</span>
    <h1>¿A qué espacio quieres entrar?</h1>
    <p>Elige la ruta para esta sesión. En los siguientes accesos podrás elegirla antes de iniciar sesión.</p>
    <div className="login-path-options">
      <button className="login-path-option" type="button" onClick={() => onSelect('client')}><strong>Cliente</strong><span>Cuenta personal, separada del espacio de la clínica.</span></button>
      <button className="login-path-option" type="button" onClick={() => onSelect('clinic')}><strong>Clínica / administrador</strong><span>Crear o administrar el espacio de una clínica.</span></button>
      <button className="login-path-option" type="button" onClick={() => onSelect('store')}><strong>Tienda / proveedor</strong><span>Crear el espacio de El Colono u otra tienda.</span></button>
      <button className="login-path-option" type="button" onClick={() => onSelect('join')}><strong>Unirme con invitación</strong><span>Entrar al equipo con el código privado de la clínica.</span></button>
    </div>
  </section></main>
}
